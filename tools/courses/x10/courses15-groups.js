'use strict';
/* Courses wave 15 (30 Nov 2026): the hand-read rows for tools/courses/x10/courses15-build.js.
   ({ lines, pageText, has, html, today, warn }) => { courses, sessions }
   Same rules as courses waves 13 and 14: every date is read from the course owner's or the course centre's own page (never an
   aggregator); the build drops any row whose quote is not on its cached page; fees only where the page states them; CPD is
   "check provider"; online-only events, exam preparation, instructor (course leader) courses, self-directed practice and courses
   for other professions only (nurses, paramedics) are left out; a session another source already holds (same course, start and
   city) is not repeated, and course ids another source owns are not used. Coordinators' and course leaders' names, phones and
   e-mails are never copied (the DEGUM portal names the organiser as a person on most courses, so the provider is given as the
   DEGUM-certified course organiser and the venue as the page states it).
   Pages:
     Ultraschall-Akademie der DEGUM course portal (www.ultraschall-akademie.de/kursportal): the list of DEGUM-certified courses
       (25 pages, sorted by start date) and one detail page per course (kurs-detail?kid=...): field, course type, format
       (Präsenz / theory online with practical exercises on site / Online), venue and address, start and end, course days, fee.
     AUC - Akademie der Unfallchirurgie course overview (kurse.auc-online.de/terminuebersicht.html): TDSC, ACT!, TXT, orthoplastic
       surgery, paediatric trauma modules, geriatric trauma master course, BOAH airway course and 3T (doctors' versions only).
       ATLS runs on the same page belong to the atls-acs course id, which courses14 owns; they are read there.
     JTCR JATEC course schedule (www.jtcr-jatec.org/jatec_stu_sche.html, Shift-JIS, decoded by tools/courses/http.js) and the
       course outline page (jatec_stu_gaiyou.html: doctors only, two days, fee). */
const fs = require('node:fs'), path = require('node:path');
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const slug = (...p) => p.filter(Boolean).join('-').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90).replace(/-+$/, '');
const okDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const de = s => { const m = String(s).match(/^(\d\d)\.(\d\d)\.(20\d\d)/); return m ? iso(m[3], m[2], m[1]) : null; };
const CC = { Deutschland: 'DE', Österreich: 'AT', Schweiz: 'CH', Luxemburg: 'LU', Italien: 'IT', Niederlande: 'NL', Belgien: 'BE', Frankreich: 'FR', Dänemark: 'DK', Polen: 'PL', Spanien: 'ES', Liechtenstein: 'LI', Tschechien: 'CZ', Portugal: 'PT', Ungarn: 'HU', Kroatien: 'HR', Slowenien: 'SI' };

module.exports = ({ lines, has, html, warn }) => {
  const courses = [], sessions = [];
  const ROOT = path.join(__dirname, '..', '..', '..');
  const held = new Set();
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions) {
    if (s.fromSource === 'courses15') continue;
    held.add([s.courseId, s.start, String(s.city).toLowerCase()].join('|'));
  }
  const SD = path.join(ROOT, 'data/courses/sources'), owned = new Set();
  for (const f of fs.readdirSync(SD)) if (/\.catalogue\.json$/.test(f) && f !== 'courses15.catalogue.json')
    for (const c of JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')).courses || []) owned.add(c.id);
  for (const c of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/catalogue.json'), 'utf8')).courses) if (!c.fromSource) owned.add(c.id);
  const ids = new Set(), natural = new Set();
  const sess = (o) => {
    if (owned.has(o.courseId)) { warn(`course owned by another source, left out: ${o.courseId} ${o.start} ${o.city}`); return; }
    if (!okDate(o.start) || !okDate(o.end || o.start) || (o.end || o.start) < o.start) { warn(`${o.id}: bad dates ${o.start} ${o.end}`); return; }
    if (days(o.start, o.end || o.start) > 14) { warn(`${o.id}: spans ${days(o.start, o.end)} days (> 14), left out`); return; }
    if (held.has([o.courseId, o.start, String(o.city).toLowerCase()].join('|'))) { warn(`held already: ${o.courseId} ${o.start} ${o.city}`); return; }
    const nk = [o.courseId, o.variant || 'full', o.start, o.end || o.start, String(o.city).toLowerCase()].join('|');
    if (natural.has(nk)) { warn(`listed twice (same course, variant, dates and city), kept once: ${o.id} ${o.sourceRef || ''}`); return; }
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
  const countries = id => [...new Set(sessions.filter(s => s.courseId === id).map(s => s.country))].sort();

  /* ================= Ultraschall-Akademie der DEGUM: certified ultrasound courses ================= */
  {
    const PORTAL = 'https://www.ultraschall-akademie.de/kursportal/kursliste';
    const LIST = n => `https://www.ultraschall-akademie.de/kursportal/kursliste?sort=beginn_datum&order=asc&seite=${n}`;
    const FIELDS = { /* DEGUM field -> course id, English name */
      'Anästhesiologie': ['degum-anaesthesia', 'anaesthesia (ultrasound-guided vascular access and nerve blocks; ultrasound in acute care)'],
      'Anästhesiologie: Echokardiografie': ['degum-anaesthesia-echo', 'anaesthesia echocardiography (TTE / TOE)'],
      'Anästhesiologie: Schmerztherapeutische Interventionen': ['degum-pain-interventions', 'ultrasound-guided pain interventions'],
      'Bewegungsorgane': ['degum-msk', 'musculoskeletal ultrasound'],
      'Bewegungsorgane: Hüfte': ['degum-infant-hip', 'infant hip ultrasound (Graf)'],
      'Chirurgie': ['degum-surgery', 'surgical ultrasound'],
      'Dermatologie': ['degum-dermatology', 'dermatological ultrasound'],
      'Echokardiografie': ['degum-echocardiography', 'echocardiography'],
      'Endosonografie': ['degum-endosonography', 'endoscopic ultrasound'],
      'Fetale Echokardiografie': ['degum-fetal-echo', 'fetal echocardiography'],
      'Gynäkologie und Geburtshilfe: gynäkologische Sonografie': ['degum-gynaecology', 'gynaecological ultrasound'],
      'Gynäkologie und Geburtshilfe: pränatale Sonografie': ['degum-prenatal', 'prenatal ultrasound (including Doppler)'],
      'Hausärztliche Versorgung': ['degum-general-practice', 'ultrasound in general practice'],
      'Innere Medizin': ['degum-internal-medicine', 'internal medicine (abdominal, thyroid, thoracic; interdisciplinary courses)'],
      'Kopf-Hals': ['degum-head-neck', 'head and neck ultrasound'],
      'Mammasonografie': ['degum-breast', 'breast ultrasound'],
      'Neurologie': ['degum-neurology', 'neurosonology (brain-supplying vessels)'],
      'Neurologie: Muskel-Nerven-Sonografie': ['degum-nerve-muscle', 'nerve and muscle ultrasound'],
      'Notfallmedizin': ['degum-emergency', 'emergency ultrasound'],
      'Ophthalmologie': ['degum-ophthalmology', 'ophthalmic ultrasound'],
      'Pädiatrie': ['degum-paediatrics', 'paediatric ultrasound'],
      'Radiologie': ['degum-radiology', 'radiology ultrasound'],
      'Thoraxsonografie': ['degum-thorax', 'thoracic ultrasound'],
      'Urologie': ['degum-urology', 'urological ultrasound'],
      'Vaskulärer Ultraschall': ['degum-vascular', 'vascular ultrasound']
    };
    const kids = [];
    for (let n = 1; n <= 40; n++) { const u = LIST(n); if (!has(u)) break; for (const m of html(u).matchAll(/kurs-detail\?kid=(\d+)/g)) if (!kids.includes(m[1])) kids.push(m[1]); }
    const fieldsUsed = new Map();
    for (const kid of kids) {
      const u = `https://www.ultraschall-akademie.de/kursportal/kurs-detail?kid=${kid}`;
      if (!need(u)) continue;
      const L = lines(u), v = k => { const i = L.indexOf(k); return i >= 0 ? L[i + 1] : null; };
      const field = v('Fachgebiet'), typ = v('Veranstaltungstyp'), area = v('Anwendungsbereich / Modul'), title = v('Veranstaltungstitel');
      const form = v('Durchführungsform'), kurstyp = v('Kurstyp'), place = v('Veranstaltungsort'), addr = v('Adresse'), be = v('Beginn | Ende');
      const f = FIELDS[field]; if (!f) { warn(`degum ${kid}: field not mapped: ${field}`); continue; }
      if (!form || /^online$/i.test(form.trim())) { warn(`degum ${kid}: online only (${form})`); continue; }
      if (!/^Präsenz$|vor Ort|Hybrid/i.test(form)) { warn(`degum ${kid}: format not kept: ${form}`); continue; }
      if (/Kursleiter|Instruktor|Train[- ]the[- ]Trainer|Prüfung|Hospitation/i.test(`${typ} ${title}`)) { warn(`degum ${kid}: type not kept: ${typ} ${title}`); continue; }
      /* courses wave 16 review: congresses, symposia and meetings (Kongress, Symposium, Tagung) are conferences, not courses */
      if (/^(Kongress|Symposium|Tagung|Jahrestagung)\b/i.test(String(typ))) { warn(`degum ${kid}: conference, not a course: ${typ}`); continue; }
      const bm = String(be).match(/^(\d\d\.\d\d\.20\d\d)[^|]*\|\s*(\d\d\.\d\d\.20\d\d)/) || String(be).match(/^(\d\d\.\d\d\.20\d\d)() \d\d:\d\d - \d\d:\d\d Uhr$/);
      if (!bm) { warn(`degum ${kid}: dates not read ${be}`); continue; }
      if (!bm[2]) bm[2] = bm[1]; /* one-day course: "dd.mm.yyyy hh:mm - hh:mm Uhr" */
      const start = de(bm[1]), end = de(bm[2]);
      const am = String(addr || '').replace(/(,\s*[^,]+)\1$/, '$1').match(/,\s*(?:[A-Z]{1,2}-?)?(\d{4,5}(?:-\d{3})?)\s+([^,]+?),\s*([^,]+)$/);
      if (!am) { warn(`degum ${kid}: address not read: ${addr}`); continue; }
      const cc = CC[am[3].trim()]; if (!cc) { warn(`degum ${kid}: country not mapped: ${am[3]}`); continue; }
      const city = am[2].replace(/\s*\((Südtirol)\)$/, '').trim();
      const dayList = []; for (let i = 0; i < L.length - 1; i++) if (/^Tag \d+$/.test(L[i])) { const d = de(L[i + 1]); if (d) dayList.push(d); }
      const consecutive = dayList.length > 1 && dayList.every((d, i) => !i || days(dayList[i - 1], d) === 1);
      const fee = v('Teilnahmegebühr Brutto'), feeN = fee && fee.match(/^([\d.]+),(\d\d)\s*€$/);
      const wl = v('Warteliste') || '';
      const book = (() => { const h = html(u), i = h.indexOf('>Veranstaltung buchen</div>'); const m = i > 0 ? h.slice(i, i + 600).match(/href='(https:\/\/[^']+)'/) : null; return m ? m[1].replace(/&amp;/g, '&') : null; })();
      const hybrid = !/^Präsenz$/.test(form);
      const notes = [];
      if (hybrid) notes.push(`format on the page: "${form}" (theory online, practical exercises on site)`);
      if (dayList.length > 1 && !consecutive) notes.push(`course days (not consecutive): ${dayList.join(', ')}`);
      if (area && area !== title) notes.push(`application area: ${area}`);
      fieldsUsed.set(f[0], f);
      sess({ id: slug(f[0], typ, city, start), courseId: f[0], variant: slug(typ, area).slice(0, 80), provider: 'DEGUM-certified course organiser (Ultraschall-Akademie der DEGUM course portal)',
        city, region: cc, country: cc, venue: [place, addr.replace(/,\s*Deutschland$/, '')].filter(Boolean).join(', ').replace(/\b((?:Privat|Gemeinschafts)?[Pp]raxis(?:gemeinschaft)?) (?:(?:Dr|Prof|PD|med)\.\s*)+[^,]+/g, '$1'), start, end,
        priceFrom: feeN ? +(feeN[1].replace(/\./g, '') + '.' + feeN[2]) : null, currency: 'EUR', priceNote: feeN ? `participation fee (gross) on the course page: ${fee}` : undefined,
        seatsStatus: /^ausgebucht/i.test(wl) ? (/Warteliste/i.test(wl) ? 'waitlist' : 'full') : /noch Plätze/i.test(wl) ? 'open' : /keine Plätze/i.test(wl) ? 'full' : /Warteliste/i.test(wl) ? 'waitlist' : null, ...(wl ? { availabilityText: wl } : {}),
        bookingUrl: book || u, ...(book ? { bookingUrlNote: 'organiser\'s booking page, linked from the DEGUM course page' } : {}),
        src: u, quote: `${title} | Durchführungsform | ${form} | Beginn | Ende | ${be}`, sourceKind: `Ultraschall-Akademie der DEGUM course portal, course details page (${kurstyp || 'DEGUM course'})`,
        sourceRef: 'degum-kid:' + kid, ...(notes.length ? { sessionNote: notes.join('; ') } : {}) });
    }
    for (const [id, f] of fieldsUsed) if (used(id)) course({ id, name: `DEGUM-certified ultrasound course: ${f[1]}`, certifyingBody: 'Deutsche Gesellschaft für Ultraschall in der Medizin (DEGUM)',
      providers: [{ name: 'Courses certified by DEGUM, listed by the Ultraschall-Akademie der DEGUM GmbH', url: 'https://www.degum.de/fachgebiete/arbeitskreise/echokardiografie/kurscurriculum/zertifizierte-veranstaltungen.html', calendar: PORTAL, verified: true }],
      countries: countries(id), typicalLength: '1–5 days (Grundkurs / Aufbaukurs / Abschlusskurs, modules)',
      formatEvidence: { sourceUrl: 'https://www.degum.de/fachgebiete/arbeitskreise/echokardiografie/kurscurriculum/zertifizierte-veranstaltungen.html', quote: 'Die Angebote richten sich an Ärztinnen und Ärzte verschiedener Fachrichtungen und umfassen Grund-, Aufbau- und Abschlusskurse sowie weitere Veranstaltungs­formate.' },
      relatedCourses: ['famus'],
      notes: 'Ultrasound courses certified by the German Society for Ultrasound in Medicine (DEGUM) in its multi-level training scheme (basic, advanced and final courses, modules); DEGUM says its certified courses are aimed at doctors of the various specialties. Dates, format, venue and fee from each course\'s page on the Ultraschall-Akademie course portal; courses held online only are left out, and courses with theory online and practical exercises on site are marked. Taught in German unless the page says otherwise; the organiser is named on the course page.' });
  }

  /* ================= AUC - Akademie der Unfallchirurgie: course overview ================= */
  {
    const U = 'https://kurse.auc-online.de/terminuebersicht.html';
    const T = [ /* title regex -> id, name, audience note; ATLS (atls-acs, courses14) and courses for nurses / paramedics are not read here */
      [/^TDSC - Terror and Disaster Surgical Care$/, 'auc-tdsc', 'TDSC: Terror and Disaster Surgical Care (AUC / DGU)', 'Course of the German Trauma Society\'s academy on surgical decision-making in mass-casualty and terror incidents, for surgeons (part of the AUC "Notfallchirurg" curriculum).'],
      [/^ACT! - Acute Care in Trauma$/, 'auc-act', 'ACT! Acute Care in Trauma (AUC)', 'Three-day AUC course for surgeons ("Für die Chirurgie") on the surgical care of the severely injured.'],
      [/^TXT-Kurs/, 'auc-txt', 'TXT: thoracic trauma course with wet lab (AUC)', 'Thoracic trauma: theory, skills and wet-lab training for surgeons ("für Chirurg:innen").'],
      [/^Orthoplastische Chirurgie Modul/, 'auc-orthoplastic', 'Orthoplastic surgery modules (AUC)', 'Strategies and operative techniques for reconstructing complex bone and soft-tissue defects of the limbs; for trauma, orthopaedic and plastic surgeons.'],
      [/^Kindertraumatologie Modul [A-Z]/, 'auc-paediatric-trauma', 'Paediatric trauma modules with osteosynthesis workshop (AUC / DGU)', 'Modular course in paediatric fracture care with hands-on osteosynthesis workshops, for trauma surgeons and orthopaedic surgeons.'],
      [/^Masterkurs Alterstraumatologie für (Unfallchirurgen|Geriater)$/, 'auc-geriatric-trauma-master', 'Geriatric trauma master course (AUC / DGU)', 'Master course on orthogeriatric co-management and fracture care, in a version for trauma surgeons and one for geriatricians.'],
      [/^Best of Airwaymanagement in HEMS - der BOAH Atemwegskurs \(für Ärzte\)$/, 'auc-boah-airway', 'BOAH airway course: airway management in HEMS, doctors\' version (AUC)', 'One-day airway management course for prehospital and HEMS doctors (the page runs a separate version for paramedics and nurses, not listed here).'],
      [/^3T - Traumatic Arrest TeamTraining \(Für Ärzte\)$/, 'auc-3t', '3T: Traumatic Arrest Team Training, doctors\' version (AUC)', 'One-day team training in invasive emergency procedures for traumatic cardiac arrest, for doctors (the version for paramedics, HEMS crew and nurses is not listed here).']
    ];
    if (need(U)) {
      const L = lines(U), byId = new Map();
      for (let i = 0; i < L.length; i++) {
        const dm = L[i].match(/^(\d\d)\.(?: - (\d\d)\.)?(\d\d)\.(20\d\d)$/) || L[i].match(/^(\d\d)\.(\d\d)\.(20\d\d)()$/);
        if (!dm) continue;
        let j = i - 1; const placesLine = /frei|Platz|Plätze|ausgebucht|Warteliste/i.test(L[j]) ? L[j--] : null;
        const sub = L[j], titleL = L[j - 1];
        const t = T.find(x => x[0].test(titleL)); if (!t) continue;
        let start, end;
        if (dm[4] === '') { start = end = iso(dm[3], dm[2], dm[1]); } /* single day "dd.mm.yyyy" */
        else { start = iso(dm[4], dm[3], dm[1]); end = iso(dm[4], dm[3], dm[2] || dm[1]); }
        const city = L[i + 1]; if (!city || /Online/i.test(city)) { warn('auc: no city / online ' + titleL); continue; }
        const price = (L[i + 2] || '').match(/^([\d.]+),- EUR$/);
        const k = L.indexOf('Ort:', i), stop = L.indexOf('Weitere Informationen', i);
        let venue = null;
        if (k > 0 && (stop < 0 || k < stop)) { const V = []; for (let q = k + 1; q < k + 6 && !/:$/.test(L[q]) && L[q] !== 'Deutschland' && L[q] !== 'Weitere Informationen'; q++) V.push(L[q].replace(/,\s*$/, '')); venue = V.join(', ') || null; }
        const cc = /Salzburg|Wien|Graz|Innsbruck/.test(city) ? 'AT' : 'DE';
        byId.set(t[1], t);
        sess({ id: slug(t[1], (titleL.match(/Modul ([A-Z])|für (Unfallchirurgen|Geriater)/) || []).slice(1).filter(Boolean)[0], city, start), courseId: t[1],
          variant: /Modul [A-Z]/.test(titleL) ? slug('modul', titleL.match(/Modul ([A-Z])/)[1]) : /für (Unfallchirurgen|Geriater)/.test(titleL) ? slug(titleL.match(/für (Unfallchirurgen|Geriater)/)[1]) : 'full',
          provider: 'AUC - Akademie der Unfallchirurgie (German Trauma Society academy)', city, region: cc, country: cc, venue, ...(venue ? {} : { venueNote: 'the overview names the city, not the venue' }),
          start, end, priceFrom: price ? +price[1].replace(/\./g, '') : null, currency: 'EUR', priceNote: price ? `course fee on the overview: ${L[i + 2]} (VAT-free)` : undefined,
          seatsStatus: placesLine && /frei/.test(placesLine) ? 'open' : placesLine && /ausgebucht/i.test(placesLine) ? 'full' : null, ...(placesLine ? { availabilityText: placesLine } : {}),
          languages: ['German'], src: U, quote: `${titleL} | ${sub} | ${L[i]} | ${city}`, sourceKind: 'AUC course overview (Terminübersicht: course, places, dates, city, fee, venue)' });
      }
      for (const [id, t] of byId) if (used(id)) course({ id, name: t[2], certifyingBody: 'AUC - Akademie der Unfallchirurgie GmbH (Deutsche Gesellschaft für Unfallchirurgie)',
        providers: [{ name: 'AUC - Akademie der Unfallchirurgie', url: 'https://kurse.auc-online.de/', calendar: U, verified: true }], countries: countries(id),
        typicalLength: id === 'auc-act' || id === 'auc-orthoplastic' ? '3 days' : /boah|3t/.test(id) ? '1 day' : '1–2 days', relatedCourses: ['atls-acs'], notes: t[3] + ' Dates, city, fee and venue from the AUC course overview; taught in German.' });
    }
  }

  /* ================= JATEC (Japan Advanced Trauma Evaluation and Care), JTCR ================= */
  {
    const U = 'https://www.jtcr-jatec.org/jatec_stu_sche.html', G = 'https://www.jtcr-jatec.org/jatec_stu_gaiyou.html';
    /* only venues whose city is named on the page; the city is not repeated for venues named after a prefecture only */
    const PLACES = [
      [/^\( 東京都（予定） \)$/, 'Tokyo', 'Tokyo', 'National Center for Global Health and Medicine, Toyama, Shinjuku (planned)', 'the page says Tokyo courses are held at the National Center for Global Health and Medicine (Shinjuku, Toyama) unless stated otherwise; this one is marked "planned"'],
      [/^茨城県\( つくば国際会議場 \)$/, 'Tsukuba', 'Ibaraki', 'Tsukuba International Congress Center (つくば国際会議場)'],
      [/^群馬県\( 前橋赤十字病院 \)$/, 'Maebashi', 'Gunma', 'Maebashi Red Cross Hospital (前橋赤十字病院)'],
      [/^福岡県\( 飯塚病院( 教育研修棟)? \)$/, 'Iizuka', 'Fukuoka', 'Iizuka Hospital (飯塚病院)'],
      [/^兵庫県\( 神戸大学医学部附属地域医療活性化センター \)$/, 'Kobe', 'Hyogo', 'Kobe University School of Medicine, Center for Community Medicine (神戸大学医学部附属地域医療活性化センター)'],
      [/^広島県\( 広島大学病院 \)$/, 'Hiroshima', 'Hiroshima', 'Hiroshima University Hospital (広島大学病院)'],
      [/^鹿児島県\( 鹿児島市内 \)$/, 'Kagoshima', 'Kagoshima', null, 'the page says "within Kagoshima city" (鹿児島市内); no venue given'],
      [/^奈良県\( 橿原市近郊 \)$/, 'Kashihara', 'Nara', null, 'the page says "near Kashihara city" (橿原市近郊); no venue given']
    ];
    if (need(U)) {
      const L = lines(U); let fy = null;
      for (let i = 0; i < L.length - 2; i++) {
        const y = L[i].match(/^(20\d\d)年度$/); if (y) { fy = +y[1]; continue; }
        const a = L[i].match(/^(\d{1,2})月(\d{1,2})日・(?:(\d{1,2})月)?(\d{1,2})日（A日程）$/);
        if (!a || !fy) continue;
        const b = L[i + 1].match(/^(\d{1,2})月(\d{1,2})日・(?:(\d{1,2})月)?(\d{1,2})日（B日程）$/); if (!b) continue;
        const where = L[i + 2], p = PLACES.find(x => x[0].test(where));
        const yr = m => (m <= 3 ? fy + 1 : fy);
        for (const [m, sched] of [[a, 'A'], [b, 'B']]) {
          const m1 = +m[1], d1 = +m[2], d2 = +m[4];
          const m2 = m[3] ? +m[3] : d2 < d1 ? (m1 % 12) + 1 : m1;
          const start = iso(yr(m1), m1, d1), end = iso(yr(m2), m2, d2);
          if (!p) { if (end >= '2026-11-30') warn(`jatec: city not named on the page, left out: ${where} ${start}`); continue; }
          sess({ id: slug('jatec', sched.toLowerCase(), p[1], start), courseId: 'jatec', variant: `schedule-${sched.toLowerCase()}`, provider: 'Japan Trauma Care and Research (JTCR), JATEC course',
            city: p[1], region: p[2], country: 'JP', venue: p[3], ...(p[4] ? { venueNote: p[4] } : {}), start, end,
            yearInferred: true, yearNote: `the page lists the dates under "${fy}年度" (Japanese fiscal year ${fy}: April ${fy} to March ${fy + 1})`,
            priceFrom: 58000, currency: 'JPY', priceNote: 'course outline page: 58,000 yen excluding tax (travel and accommodation extra)', languages: ['Japanese'],
            sessionNote: `day 1 (${start}) is an interactive web seminar taken from home; day 2 (${end}) is the in-person course at the venue (schedule ${sched})`,
            bookingUrlNote: 'apply through the JATEC system during the application window shown on the page (an e-learning test must be passed first)',
            src: U, quote: `${fy}年度 | ${L[i]} | ${L[i + 1]} | ${where}`, sourceKind: 'JTCR JATEC course schedule page (dates, venue, application window)' });
        }
      }
      if (used('jatec')) course({ id: 'jatec', name: 'JATEC: Japan Advanced Trauma Evaluation and Care course', certifyingBody: 'Japan Trauma Care and Research (JTCR) / Japanese Association for the Surgery of Trauma',
        providers: [{ name: 'Japan Trauma Care and Research (JTCR)', url: G, calendar: U, verified: true }], countries: ['JP'], typicalLength: '2 days (web seminar, then one in-person day a week later)',
        variants: { 'schedule-a': 'A schedule: web seminar on a Saturday, in-person day the following Saturday', 'schedule-b': 'B schedule: web seminar on a Saturday, in-person day the following Sunday' },
        formatEvidence: { sourceUrl: G, quote: '医師免許を有すること' }, relatedCourses: ['atls', 'atls-acs'],
        notes: 'Japan\'s initial trauma care course for doctors (the outline page requires a medical licence and says the course assumes some clinical experience). Since July 2022 day 1 is a web seminar and day 2 an in-person course (JTCR renewal notice, www.jtcr-jatec.org/jatec-renewal_220311.pdf). Dates and venue from the JTCR schedule page; courses whose venue is named only by prefecture and institution are left out. Taught in Japanese.' });
    }
  }

  /* ================= DIVI Akademie calendar: courses certified by DIVI ("Fortbildung nach DIVI") =================
     courses wave 16. DIVI (Deutsche Interdisziplinäre Vereinigung für Intensiv- und Notfallmedizin) certifies these course
     formats and lists each certified run in its calendar; only the "Fortbildung nach DIVI" category is read (other entries are
     third-party events posted to the calendar). One detail page per run: title, category, dates, venue, organiser web page.
     Left out: formats whose DIVI course page does not name doctors as an audience (TriK), Delirexpert:in (multi-week nurse-led
     programme), runs whose venue line names no town (e.g. "Asklepios Institut für Notfallmedizin"). Contact names, phones and
     e-mails on the pages are not copied. */
  {
    const CAL = 'https://akademie.divi.de/veranstaltungskalender-kongresse-kurse-seminare?filter_from=2026-11-30&filter_category=6';
    const LISTS = [CAL, ...[2, 3, 4, 5, 6, 7].map(n => `${CAL}&page=${n}`)];
    const CP = p => `https://akademie.divi.de/kurse/divi-zertifizierte-kurse/${p}`;
    const TYPES = [ /* title regex, id, variant, name, course page, audience quote (on the course page), length */
      [/Kids/, 'divi-anna-kids', 'full', 'ANNA Kids: airway management and anaesthesia for children in emergency and acute medicine (DIVI-certified)', CP('anna-kurs-teilnehmer'), 'Nicht-/ Ärztliche Mitarbeitende aus den innerklinischen Notfall- und Akutbereichen', '1 day'],
      [/ANNA/, 'divi-anna', 'full', 'ANNA: airway management and anaesthesia in emergency and acute medicine (DIVI-certified)', CP('anna-kurs-teilnehmer'), 'Nicht-/ Ärztliche Mitarbeitende aus den innerklinischen Notfall- und Akutbereichen', '2 days'],
      [/Trauma ?Management.*Schockraum/i, 'divi-traumamanagement', 'schockraum', 'TraumaManagement® (DIVI-certified): Schockraum (in-hospital) and Premium (prehospital) formats', CP('traumamanagement-teilnehmer'), 'alle in der Schockraumversorgung eingebundenen ärztlichen und pflegerischen Mitarbeitende', '2–3 days'],
      [/Trauma ?Manage?ment.*premium/i, 'divi-traumamanagement', 'premium', null, CP('traumamanagement-teilnehmer'), null, null],
      [/Intensivtransport.*Refresher/i, 'divi-intensive-transport', 'refresher', 'Intensive care transport course (Intensivtransportkurs nach DIVI)', CP('intensivtransportkurs-teilnehmer'), 'Der Kurs richtet sich an Ärztinnen und Ärzte sowie medizinisches Fachpersonal, welches im Intensivtransport tätig ist', '2–3 days (refresher: 1 day)'],
      [/Intensivtransport|INTENSIVTRANSPORT/i, 'divi-intensive-transport', 'full', null, null, null, null],
      [/SMINT/, 'divi-smint', 'full', 'SMINT: trauma-room management in interprofessional emergency teams (DIVI-certified)', CP('smint'), 'Ärzt:innen,', '2–3 days'],
      [/Bronchoskopie/, 'divi-bronchoscopy-icu', 'full', 'Bronchoscopy in intensive care medicine and anaesthesiology (DIVI-certified)', CP('bronchoskopie-auf-intensiv'), 'Dieser Kurs richtet sich an in der Intensivmedizin oder in der Anästhesiologie tätige Ärztinnen und Ärzte', '1 day'],
      [/Kindernotfall/, 'divi-paediatric-emergency', 'full', 'Paediatric emergency course (Kindernotfallkurs nach DIVI)', CP('kindernotfallkurs'), 'Ärzt:innen', '2 days'],
      [/Notfalltraining Neonatologie/, 'divi-neonatal-emergency', 'full', 'Neonatal emergency training (Notfalltraining Neonatologie nach DIVI)', CP('notfalltraining-neonatologie'), '- Ärzte mit Fachrichtung Pädiatrie / Neonatologie', '1 day'],
      [/APTC|Advanced Prehospital Trauma Care/, 'divi-aptc', 'full', 'APTC: Advanced Prehospital Trauma Care provider course (DIVI-certified)', CP('aptc'), 'Erfahrene Notärzt:innen', '2 days'],
      [/NIV/, 'divi-paediatric-niv', 'full', 'Paediatric non-invasive ventilation course (DIVI-certified)', CP('paediatrischer-niv-kurs'), 'Ärzt:innen', '1 day'],
      [/^DIVI-Delirmanagement-Kurs$/, 'divi-delirium', 'full', 'Delirium management course (DIVI-certified)', CP('delirmanagement'), 'Ärztliches, pflegerisches und therapeutisches Fachpersonal mit intensivmedizinischem Basiswissen.', '2 days']
    ];
    const TOWNS = [['Düsseldorf'], ['Hamburg'], ['Ludwigshafen'], ['Frankfurt', 'Frankfurt am Main'], ['Berliner', 'Berlin', 'the venue is the "Berliner Simulations- & Trainingszentrum"'], ['Berlin'],
      ['Berner', 'Bern', 'the venue is the "Berner Simulations- und CPR-Zentrum (Schweiz)"', 'CH'], ['Bielefeld'], ['Fürth'], ['Bremen'], ['Burghausen'], ['Elsfleth'], ['Bad Soden', 'Bad Soden am Taunus'],
      ['Eisenstadt', 'Eisenstadt', null, 'AT'], ['Hildesheim'], ['Krefeld'], ['Kiel'], ['Lübeck'], ['Passau'], ['Würzburg'], ['St. Ingbert'], ['Münster'], ['Ulm'], ['Erfurt'], ['Ingolstadt'],
      ['Mainz'], ['Potsdam'], ['Neuhausen auf den Fildern'], ['Freiburg', 'Freiburg im Breisgau']];
    const MONDE = { Januar: 1, Februar: 2, März: 3, April: 4, Mai: 5, Juni: 6, Juli: 7, August: 8, September: 9, Oktober: 10, November: 11, Dezember: 12 };
    const urls = [];
    for (const l of LISTS) if (has(l)) for (const m of html(l).matchAll(/href="(\/veranstaltungskalender-kongresse-kurse-seminare\/\d+-[^"?#]+)"/g)) { const u = 'https://akademie.divi.de' + m[1]; if (!urls.includes(u)) urls.push(u); }
    const byId = new Map();
    for (const u of urls) {
      if (!need(u)) continue;
      const L = lines(u), k = L.indexOf('iCal Kalender'); if (k < 0) { warn('divi: no event block ' + u); continue; }
      const title = L[k + 1], at = (lab) => { const i = L.indexOf(lab, k); return i > 0 && i < k + 20 ? L[i + 1] : null; };
      if (at('Kategorie') !== 'Fortbildung nach DIVI') continue;
      const dl = at('Dates') || at('Datum'), place = at('Veranstaltungsort'), web = at('Webseite');
      const t = TYPES.find(x => x[0].test(title)); if (!t) { warn(`divi: format not kept: ${title}`); continue; }
      const dm = String(dl).match(/^(\d{1,2})\. (\S+) (20\d\d) \d\d:\d\d - (?:(\d{1,2})\. (\S+) (20\d\d) )?\d\d:\d\d$/);
      if (!dm || !MONDE[dm[2]] || (dm[4] && !MONDE[dm[5]])) { warn(`divi: dates not read: ${dl} ${u}`); continue; }
      const start = iso(dm[3], MONDE[dm[2]], dm[1]), end = dm[4] ? iso(dm[6], MONDE[dm[5]], dm[4]) : start;
      const town = TOWNS.find(x => new RegExp(`(^|[\\s,(/])${x[0].replace('.', '\\.')}($|[\\s,)/°])`).test(place || ''));
      if (!town) { warn(`divi: venue names no town: ${place} ${u}`); continue; }
      const cc = town[3] || 'DE', city = town[1] || town[0];
      const base = TYPES.find(x => x[1] === t[1] && x[3]);
      byId.set(t[1], base);
      sess({ id: slug(t[1], t[2] === 'full' ? '' : t[2], city, start), courseId: t[1], variant: t[2], provider: 'DIVI-certified course centre (DIVI Akademie calendar)',
        city, region: cc, country: cc, venue: place, ...(town[2] ? { cityNote: town[2] } : {}), start, end, languages: ['German'],
        bookingUrl: web && /^https:\/\//.test(web) ? web : u, ...(web && /^https:\/\//.test(web) ? { bookingUrlNote: 'course centre\'s own page, linked from the DIVI calendar entry' } : {}),
        src: u, quote: `${title} | Kategorie | Fortbildung nach DIVI | ${dl} | Veranstaltungsort | ${place}`, sourceKind: 'DIVI Akademie calendar entry (Fortbildung nach DIVI: title, dates, venue)',
        sourceRef: 'divi:' + (u.match(/\/(\d+)-/) || [])[1] });
    }
    for (const [id, t] of byId) if (used(id)) course({ id, name: t[3], certifyingBody: 'Deutsche Interdisziplinäre Vereinigung für Intensiv- und Notfallmedizin (DIVI)',
      providers: [{ name: 'Course centres certified by DIVI, listed in the DIVI Akademie calendar', url: t[4], calendar: CAL, verified: true }], countries: countries(id), typicalLength: t[6],
      ...(id === 'divi-traumamanagement' ? { variants: { schockraum: 'TraumaManagement® Schockraum (in-hospital trauma room)', premium: 'TraumaManagement® Premium (prehospital)' } } : {}),
      ...(id === 'divi-intensive-transport' ? { variants: { full: 'Intensive care transport course', refresher: 'One-day refresher with a focus topic' } } : {}),
      formatEvidence: { sourceUrl: t[4], quote: t[5] }, relatedCourses: [],
      notes: `A course format certified by DIVI (German Interdisciplinary Association for Intensive Care and Emergency Medicine); DIVI's course page lists doctors among the target audience ("Zielgruppe"). Dates and venue from each run's entry in the DIVI Akademie calendar (category "Fortbildung nach DIVI"); run by certified course centres; taught in German.` });
  }

  return { courses, sessions };
};
