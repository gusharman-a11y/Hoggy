'use strict';
/* Courses wave 17 (1 Dec 2026): the hand-read rows for tools/courses/x10/courses17-build.js.
   ({ lines, pageText, has, html, today, warn }) => { courses, sessions }
   Same rules as courses waves 13 to 16: every date is read from the course owner's or the certifying body's own page or calendar
   (never an aggregator); the build drops any row whose quote is not on its cached page; fees only where the page states them; CPD
   is "check provider"; online-only events, webinars, seminars, symposia, congresses, exam preparation, instructor courses,
   self-directed practice and courses for other professions only (operating room personnel, nurses, students) are left out; a
   session another source already holds (same course, start and city) is not repeated, and course ids another source owns are not
   used. Course leaders' names, phones and e-mails are never copied.
   Pages (cached by tools/courses/x10/cache-fetch.js; PDFs are kept as their pdftotext -layout text, see cache-fetch.js):
     AO Foundation course calendars (www.aofoundation.org/<division>/education/...course-calendars): the regional PDF calendars of
       AO Trauma, AO Spine, AO Recon, AO CMF and AO Sports (aof-p-001.sitecorecontenthub.cloud/api/public/content/asset-...). Each
       row: dates, language, city and country, title. Courses only (titles with Course / Curso / Kurs / Cours / Corso); seminars,
       symposia, webinars, online and hospital-based events, ORP (operating room personnel) and student courses are left out, as
       are rows whose city is "TBC" / "To be defined".
     Ultraschallkurse Wien (www.ultraschallkurse-wien.at/kurse/...): ÖGUM-guideline ultrasound courses in Vienna, one page per
       course with its dates and fees (the ÖGUM calendar lists them; the dates are taken from the organiser's own pages).
     American Burn Association ABLS course list (www.ameriburn.org/events?category=abls, all pages): Advanced Burn Life Support
       Live (one-day instructor-led) courses, title with city and the date line.
     ReAlive training centre, Würzburg (re-alive.de/kurse/erweiterte-notfallversorgung/invasive-notfalltechniken-kurs): the invasive
       emergency techniques day, its dates, places and fee (found through the DIVI Akademie calendar; its AHA runs are in courses14).
     Flörke Med, Bad Salzuflen (www.floerke-med.de/kursangebot/): WINFOCUS-recognised critical care ultrasound and emergency
       ultrasound courses, table of title, dates and city.
     Ortenau Klinikum, Offenburg (notfall.ortenau-klinikum.de/.../rescue-lab-nasim25/): NASim25 emergency physician simulation course.
     FranziskusSIM, St. Franziskus-Hospital Münster: introductory intensive care course (in-person version) and the paediatric
       anaesthesia compact seminar (e-learning, then a practice day); its AHA courses are in courses14.
     ISUOG approved courses (www.isuog.org/event/...): in-person approved courses whose page names the city. */
const fs = require('node:fs'), path = require('node:path');
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const slug = (...p) => p.filter(Boolean).join('-').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90).replace(/-+$/, '');
const okDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

/* country name (English, as the calendars print it) -> ISO 3166-1 alpha-2 (withdrawn codes such as DD for Germany are skipped) */
const DEPRECATED = new Set(['DD', 'FX', 'YU', 'CS', 'SU', 'TP', 'ZR', 'BU', 'NT', 'QU', 'UK', 'AN', 'YD', 'VD', 'DY', 'HV', 'NH', 'RH', 'EU', 'EZ', 'UN', 'QO', 'XA', 'XB']);
const COUNTRY = (() => {
  const dn = new Intl.DisplayNames(['en'], { type: 'region' }), m = new Map();
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const cc = String.fromCharCode(a, b); if (DEPRECATED.has(cc)) continue; let n; try { n = dn.of(cc); } catch { continue; }
    if (n && n !== cc && !/Unknown/.test(n) && !m.has(n.toLowerCase())) m.set(n.toLowerCase(), cc); /* first code wins: FR before FX, RS before YU */
  }
  const alias = { 'united states': 'US', usa: 'US', 'united kingdom': 'GB', 'korea, republic of': 'KR', 'republic of korea': 'KR', 'hongkong': 'HK', 'hong kong': 'HK',
    'türkiye': 'TR', turkey: 'TR', 'czech republic': 'CZ', czechia: 'CZ', 'bolivia, plurinational state of': 'BO', 'taiwan': 'TW', 'viet nam': 'VN', vietnam: 'VN',
    'iran, islamic republic of': 'IR', 'russian federation': 'RU', 'united arab emirates': 'AE', 'the netherlands': 'NL', netherlands: 'NL', 'south africa': 'ZA' };
  for (const [k, v] of Object.entries(alias)) m.set(k, v);
  return m;
})();
const US_STATES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' '));

module.exports = ({ has, html, lines, warn }) => {
  const courses = [], sessions = [];
  const ROOT = path.join(__dirname, '..', '..', '..');
  const held = new Set();
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions) {
    if (s.fromSource === 'courses17') continue;
    held.add([s.courseId, s.start, String(s.city).toLowerCase()].join('|'));
  }
  const SD = path.join(ROOT, 'data/courses/sources'), owned = new Set();
  for (const f of fs.readdirSync(SD)) if (/\.catalogue\.json$/.test(f) && f !== 'courses17.catalogue.json')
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

  /* ================= AO Foundation: regional course calendars (PDF) ================= */
  {
    const A = 'https://aof-p-001.sitecorecontenthub.cloud/api/public/content/asset-';
    const DIV = {
      trauma: { name: 'AO Trauma', page: 'https://www.aofoundation.org/trauma/education/AO-Trauma-course-calendars', finder: 'https://www.aofoundation.org/trauma/education/courses-and-events',
        quote: 'AO Trauma provides accredited and high-quality educational activities to thousands of surgeons and health care professionals each year.', who: 'orthopaedic trauma surgeons',
        cals: { 'd7f6a671346a49f1ac1ad4e8781bc290': 'Asia Pacific', '0acaef36d5ad4ce0bb1296c8486f629c': 'Europe and Southern Africa', '578aae45799b4c2fb368e340204f8a8b': 'North America',
          '1d7fd8b842774d35a46ea7fb2f5e649e': 'Germany, Austria and Switzerland', '452f9f80e3084b3983404c08759ed7ef': 'Middle East and Northern Africa', 'f348aff66d2e41e5bf917431a5f5dfac': 'Latin America' } },
      spine: { name: 'AO Spine', page: 'https://www.aofoundation.org/spine/education/AO-Spine-course-calendars', finder: 'https://www.aofoundation.org/spine/education/Courses-Events',
        quote: 'AO Spine provides accredited and high-quality educational activities to thousands of surgeons and health care professionals each year.', who: 'spine surgeons (orthopaedic and neurosurgical)',
        cals: { 'abdaaf4bfd2142f78acbc3a8b899683c': 'Asia Pacific', '98cca49f994c4ffca16772bb70fe1d2f': 'Europe and Southern Africa', '48633f00e6d6417bbf63de3545d4a501': 'North America',
          '324c7f1384c742099ae73ace0449a453': 'Middle East and Northern Africa', 'e857f35c08cc4c25bf78920207e798e6?v=d62def5a': 'Latin America' } },
      recon: { name: 'AO Recon', page: 'https://www.aofoundation.org/recon/education/course-calendars', finder: 'https://www.aofoundation.org/recon/education/Courses-Events',
        quote: 'AO Recon provides accredited and high-quality educational activities to thousands of surgeons and health care professionals each year.', who: 'orthopaedic surgeons (hip and knee arthroplasty)',
        cals: { 'f9f019a187ff48fb960ad18d09455700': 'Asia Pacific', 'd9133967ffde42a6ac47d7dcfa267976': 'Europe and Southern Africa', '7c1b775a434349f1b3dce7120afb606d': 'North America',
          '9df8fa5608d8429faadcf309ef6590d1': 'Latin America', 'd5d8a900c0694aa49631433ee0472581': 'Middle East and Northern Africa' } },
      cmf: { name: 'AO CMF', page: 'https://www.aofoundation.org/cmf/education/AO-CMF-course-calendars', finder: 'https://www.aofoundation.org/cmf/education/AO-CMF-course-calendars',
        quote: 'AO CMF provides accredited and high-quality educational activities to thousands of surgeons and health care professionals each year.', who: 'craniomaxillofacial, oral and maxillofacial, plastic and ENT surgeons',
        cals: { '66dac2b3af4d49b785194415739874e3': 'Asia Pacific', 'fe51d7f7839e45188a4d4a2dd42adcf8': 'Asia Pacific (seminars)', '336f2b0f83ba456ab04b104d2414e342': 'Europe and Southern Africa',
          'e64e2a2627304b329b79042230779403': 'North America', 'f0f3cebcd204487f8a8ac4207b9fb6db': 'Middle East and Northern Africa', 'd5a12708ea6d4879a27eb014ca22ddc8': 'Latin America' } },
      sports: { name: 'AO Sports', page: 'https://www.aofoundation.org/sports/education', finder: 'https://www.aofoundation.org/sports/education',
        quote: 'AO Sports provides various training opportunities for orthopedic surgeons to extend knowledge and develop competencies in the surgical treatment of sports injuries', who: 'orthopaedic surgeons (sports injuries)',
        cals: { 'b453d070e28f4a3095a25636566ec28b': 'worldwide' } }
    };
    const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const mon = s => MON[String(s).slice(0, 3).toLowerCase()];
    const DATE = /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:\s*[–-]\s*(?:(Jan\w*|Feb\w*|Mar\w*|Apr\w*|May|Jun\w*|Jul\w*|Aug\w*|Sep\w*|Oct\w*|Nov\w*|Dec\w*)\s+)?(\d{1,2}))?(?:,\s*(20\d\d))?/;
    const segsOf = raw => { const out = [], re = /\S+(?: \S+)*/g; let x; while ((x = re.exec(raw))) out.push({ s: x[0], o: x.index }); return out; };
    /* one calendar's text (pdftotext -layout) -> rows; columns are told apart by their offsets on the date line */
    const parse = txt => {
      const L = txt.split('\n'), rows = [];
      const ty = L.slice(0, 30).join(' ').match(/(?:Events|Calendar|Veranstaltungen)\s+(20\d\d)(?!\s*[-–]\s*20)/), titleYear = ty ? +ty[1] : null;
      let cur = null, secYear = null, blank = false, pending = null;
      for (let i = 0; i < L.length; i++) {
        const raw = L[i]; if (!raw.trim()) { blank = true; continue; }
        const wasBlank = blank; blank = false;
        const sh = raw.trim().match(/^(20\d\d) (Courses|Events|Kurse|Cursos|Veranstaltungen)$/); if (sh) { secYear = +sh[1]; cur = null; continue; }
        if (/^www\.|^\d+$/.test(raw.trim())) { cur = null; continue; }
        /* a title printed above its date line (three-line titles are centred on the date line) */
        if (wasBlank && /^\s{30,}\S/.test(raw) && i + 1 < L.length && DATE.test(L[i + 1].trim()) && L[i + 1].match(/^\s*/)[0].length < 4 && segsOf(L[i + 1]).length <= 3) { pending = { ...segsOf(raw)[0], line: raw.trim() }; continue; }
        const lead = raw.match(/^\s*/)[0].length, m = raw.slice(lead).match(DATE);
        if (m && lead < 4) {
          const segs = segsOf(raw); let k = 1, lang = null;
          const lm = segs[0].s.match(/\|\s*(\S+)$/); if (lm) lang = lm[1];
          else if (segs[1] && /^\|\s*\S+$/.test(segs[1].s)) { lang = segs[1].s.replace(/^\|\s*/, ''); k = 2; }
          cur = { lang, city: segs[k] ? segs[k].s : null, cityO: segs[k] ? segs[k].o : null, title: segs[k + 1] ? segs[k + 1].s : null, titleO: segs[k + 1] ? segs[k + 1].o : null,
            line: segs.map(x => x.s).join(' '), m, secYear, above: null };
          if (!cur.title && pending) { cur.title = pending.s; cur.titleO = pending.o; cur.above = pending.line; }
          pending = null; rows.push(cur); continue;
        }
        pending = null;
        if (cur) for (const sg of segsOf(raw)) {
          if (cur.titleO != null && sg.o >= cur.titleO - 3) cur.title += ' ' + sg.s;
          else if (cur.cityO != null && sg.o >= cur.cityO - 3) cur.city = (cur.city || '') + ' ' + sg.s;
          else if (/^\|\s*\S+$/.test(sg.s) && !cur.lang) cur.lang = sg.s.replace(/^\|\s*/, '');
        }
      }
      for (const r of rows) {
        const m = r.m, y = m[5] ? +m[5] : (r.secYear || titleYear);
        r.yearFrom = m[5] ? 'date' : r.secYear ? 'section' : 'title';
        if (!y) continue;
        const m1 = mon(m[1]), d1 = +m[2], m2 = m[3] ? mon(m[3]) : m1, d2 = m[4] ? +m[4] : d1;
        r.start = iso(y, m1, d1); r.end = iso(m2 < m1 ? y + 1 : y, m2, d2); r.year = y;
      }
      return rows;
    };
    const SPEC = /\s*\((?:with|mit|con)\b[^)]*(?:specimens?|Präparat|especímenes)[^)]*\)|(?:^|\s+)with Human Anatomical Specimens?\b/ig;
    const DIVNAME = /^(?:E\d+\s*-\s*)?(?:Curso\s+(?:Avanzado\s+|Masters?\s+|Híbrido\s+(?:Subregional\s+)?)?)?AO\s+(?:Trauma\/AO Recon|Trauma\/Recon|Trauma|Spine|Recon|CMF|Sports)\b/i;
    /* title -> { id, topic } (null: not a course); principal courses in other languages share the English course's id */
    const CANON = [
      [/Basic Principles (?:of|in Operative) Fracture Management|Principios Básicos del Tratamiento de Fracturas|Princípios Básicos do Tratamento de Fraturas|Básico en principios del manejo de las fracturas|Blended Kurs I\b/i, 'ao-trauma-basic-principles', 'Basic Principles of Fracture Management'],
      [/Advanced Principles of Fracture Management|Principios Avanzados del Tratamiento de Fracturas|Avanzado de los principios del tratamiento de las fracturas|Blended Kurs II\b/i, 'ao-trauma-advanced-principles', 'Advanced Principles of Fracture Management'],
      [/Introductory Course to Fracture Management|Principles of Fracture Management for Interns/i, 'ao-trauma-introductory', 'Introductory Course to Fracture Management'],
      [/Principles of Total Hip and Knee Arthroplasty|Principios de la Artroplastia Total de Cadera y Rodilla/i, 'ao-recon-principles-hip-knee-arthroplasty', 'Principles of Total Hip and Knee Arthroplasty'],
      [/Complex Total Hip (?:and|&) Knee Arthroplasty|Artroplastia Compleja de Cadera y Rodilla/i, 'ao-recon-complex-hip-knee-arthroplasty', 'Complex Total Hip and Knee Arthroplasty'],
      [/Complex Total Hip Arthroplasty|Artroplastia Compleja y de Revisión de la Cadera/i, 'ao-recon-complex-hip-arthroplasty', 'Complex Total Hip Arthroplasty'],
      [/Complex Total Knee Arthroplasty|Artroplastia Compleja y de Revisión de la Rodilla/i, 'ao-recon-complex-knee-arthroplasty', 'Complex Total Knee Arthroplasty'],
      [/Management of Facial Trauma(?! for)|Manejo del Trauma Facial|Management des fazialen Traumas/i, 'ao-cmf-management-facial-trauma', 'Management of Facial Trauma'],
      [/Principles and Treatment of Spinal Disorders/i, 'ao-spine-principles-treatment-spinal-disorders', 'Principles and Treatment of Spinal Disorders']
    ];
    const LEAVE = /online|webinar|web seminar|seminar|seminario|symposi|simposio|congress|kongress|annual meeting|session|@|masterclass|\bORP\b|operating room personnel|OR personnel|personal de quirófano|personnel du bloc|nurs|Medizinstudent|Studierend|student|\bHBS\b|hospital[- ]based|prüfung|exam|universal learning module/i;
    const divOf = (title, calDiv) => /AO Trauma\/(?:AO )?Recon/i.test(title) ? 'trauma' : /AO Spine/i.test(title) ? 'spine' : /AO Recon/i.test(title) ? 'recon' : /AO CMF/i.test(title) ? 'cmf' : /AO Sports/i.test(title) ? 'sports' : /AO Trauma/i.test(title) ? 'trauma' : calDiv;
    const types = new Map();
    for (const [div, D] of Object.entries(DIV)) for (const [asset, region] of Object.entries(D.cals)) {
      const u = A + asset; if (!need(u)) continue;
      for (const r of parse(html(u))) {
        if (!r.start || !r.title || !r.city) { if (r.line && r.start >= '2026-11-30') warn(`ao ${div}: row not read: ${r.line}`); continue; }
        if (r.end < '2026-11-30') continue;
        let title = r.title.replace(/\s+/g, ' ').trim();
        if (LEAVE.test(title) || LEAVE.test(r.city)) continue;
        if (!/\b(course|curso|kurs|cours|corso|masterkurs)\b|Kurs\b/i.test(title)) continue;
        const cp = r.city.replace(/\s+/g, ' ').split(/\s*,\s*/);
        if (cp.length < 2 || /^(tbc|tbd|tba|to be defined|to be confirmed)$/i.test(cp[0]) || / or /.test(cp[0])) { warn(`ao ${div}: city not stated: ${r.city} (${title})`); continue; }
        const cc = COUNTRY.get(cp.slice(1).join(', ').toLowerCase()) || COUNTRY.get(cp[cp.length - 1].toLowerCase()) || (cp[cp.length - 1].toLowerCase() === 'hongkong' ? 'HK' : null);
        if (!cc) { warn(`ao ${div}: country not mapped: ${r.city}`); continue; }
        const st = cp.length === 3 && cc === 'US' && US_STATES.has(cp[1]) ? cp[1] : null;
        const city = cp[0];
        const d = divOf(title, div);
        const canon = CANON.find(([re]) => re.test(title));
        let id, topic;
        if (canon) { [, id, topic] = canon; if (!id.startsWith('ao-' + d) && !(d === 'trauma' && id.startsWith('ao-trauma'))) id = id; }
        else {
          topic = title.replace(DIVNAME, '').replace(/^\s*(?:DACH\s+|NA\s+|Latin America\s+|German\s+|Lighthouse\s+|Regional\s+|Blended\s+)*/i, '')
            .replace(/^(?:Advanced\s+Level\s+|Principles\s+Level\s+|Masters\s+Level\s+|Advanced\s+|Principles\s+|Master\s+|Masters\s+)?(?:Live Surgery & Simulation\s+|Anatomical Specimen\s+|Specimen\s+|Cadaver\s+|Fellows\s+)*(?:Course|Curso|Kurs|Cours|Corso)(?: de Base| Avanzado| Avanzato| Latin America)?\s*[—–:-]?\s*/i, '')
            .replace(SPEC, '').replace(/\s*\(Optional:[^)]*\)/i, '').replace(/\s+/g, ' ').trim()
            .replace(/^(?:de Simulación|Avanzato|Latin America)\s*/i, '').replace(/^[\s—–:-]+/, '').replace(/\s*\bNA\s*-\s*/, ': ').trim();
          if (/^(?:Masterkurs|Master Kurs)\s*[—–-]\s*/i.test(topic)) topic = topic.replace(/^(?:Masterkurs|Master Kurs)\s*[—–-]\s*/i, '');
          if (cc === 'US' || cc === 'CA') topic = topic.replace(new RegExp('\\s+(?:' + city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '|Ft\\.? Lauderdale)(?:\\s+#\\d+)?$', 'i'), '');
          if (!topic || /^\(/.test(topic) || /^(course|curso|kurs)$/i.test(topic)) topic = title.replace(DIVNAME, '').replace(SPEC, '').replace(/^\s*NA\s+/, '').trim();
          if (/\s\S+\s+Course$/i.test(topic)) topic = topic.replace(/\s+Course$/i, '');
          id = `ao-${d}-${slug(topic)}`.slice(0, 70).replace(/-+$/, '');
        }
        const specimens = SPEC.test(title); SPEC.lastIndex = 0;
        const blended = /blended|híbrido|hybrid/i.test(title);
        if (!types.has(id)) types.set(id, { id, d, topic, title, specimens: false });
        if (specimens) types.get(id).specimens = true;
        const quote = r.above ? `${r.line} | ${r.above}` : r.line;
        sess({ id: slug(id, city, r.start), courseId: id, provider: `${DIV[d].name} (AO Foundation)`, city, region: st || cc, country: cc,
          start: r.start, end: r.end, languages: r.lang ? [r.lang] : undefined,
          ...(r.yearFrom !== 'date' ? { yearInferred: true, yearNote: r.yearFrom === 'section' ? `year from the calendar's "${r.year} Courses" heading` : `year from the calendar's title (${r.year})` } : {}),
          bookingUrl: D.finder, bookingUrlNote: `${D.name} course and event finder; the calendar links each course to its registration page`,
          src: u, quote, sourceKind: `${D.name} course calendar (${region}, PDF): dates, language, city, course title`,
          sessionNote: [title !== `${DIV[d].name} Course—${topic}` ? `Calendar title: ${title}` : null, blended ? 'Blended course: online modules first, then the in-person part' : null].filter(Boolean).join('. ') || undefined });
      }
    }
    for (const [id, t] of types) if (used(id)) {
      const D = DIV[t.d];
      course({ id, name: `${D.name} course: ${t.topic}${t.specimens ? ' (with anatomical specimens)' : ''}`, certifyingBody: 'AO Foundation',
        providers: [{ name: `${D.name} (AO Foundation) and its regional and national chapters`, url: D.page, calendar: D.page, verified: true }],
        countries: countries(id), typicalLength: '1–5 days (see each session)',
        formatEvidence: { sourceUrl: D.page, quote: D.quote }, relatedCourses: [],
        notes: `An AO Foundation (${D.name}) course for ${D.who}; AO's course calendar page says its courses are for surgeons and health care professionals. Dates, city and language from ${D.name}'s regional course calendars (PDF). Operating room personnel (ORP) courses, webinars, seminars and symposia in the same calendars are not included. Many courses are blended (online modules first) and some use anatomical specimens.` });
    }
  }

  /* ================= Ultraschallkurse Wien (ÖGUM-guideline ultrasound courses) ================= */
  {
    const MO = { 'jänner': 1, januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
    const B = 'https://www.ultraschallkurse-wien.at/kurse/';
    const PAGES = {
      'grundkurs-abdomenultraschall/': ['oegum-vienna-abdominal-basic', 'Abdominal ultrasound basic course (ÖGUM guideline), Vienna', '2 days'],
      'grundkurs-gefaessultraschall/': ['oegum-vienna-vascular-basic', 'Vascular ultrasound basic course "All in" (ÖGUM guideline), Vienna', '2 days'],
      'grundkurs-gefaessultraschall-carotis-tvt/': ['oegum-vienna-carotid-dvt', 'Vascular ultrasound basic course: carotid and deep vein thrombosis (ÖGUM guideline), Vienna', '2 days'],
      'notfallsonographie-efast/': ['oegum-vienna-efast', 'Emergency ultrasound (eFAST) course (ÖGUM guideline), Vienna', '1 day']
    };
    for (const [pth, [id, name, len]] of Object.entries(PAGES)) {
      const u = B + pth; if (!need(u)) continue;
      const L = lines(u);
      const fee = L.find(x => /^€ [\d.]+,00$/.test(x)), feeT = L.find(x => /^für Ärzte:innen in Ausbildung: € [\d.]+,00$/.test(x));
      const audience = L.find(x => /entspricht den Richtlinien der Österreichischen Gesellschaft für Ultraschall in der Medizin/.test(x));
      let n = 0;
      for (const x of L) {
        const m = x.match(/^(\d{1,2})\.(?: & (\d{1,2})\.)? (Jänner|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember) (20\d\d) in (Wien)$/);
        if (!m) continue;
        const start = iso(m[4], MO[m[3].toLowerCase()], m[1]), end = iso(m[4], MO[m[3].toLowerCase()], m[2] || m[1]);
        const lo = feeT ? +feeT.match(/€ ([\d.]+),00/)[1].replace('.', '') : null;
        sess({ id: slug(id, start), courseId: id, provider: 'Ultraschallkurse Wien', city: 'Vienna', region: 'Vienna', country: 'AT', start, end,
          languages: ['German'], ...(lo ? { priceFrom: lo, currency: 'EUR', priceNote: `doctors in training ${feeT.replace(/^für Ärzte:innen in Ausbildung: /, '')}; full fee ${fee}` } : {}),
          src: u, quote: [x, fee, feeT].filter(Boolean).join(' | '), sourceKind: 'organiser\'s course page (dates, fees)' });
        n++;
      }
      if (n && used(id)) course({ id, name, certifyingBody: 'Österreichische Gesellschaft für Ultraschall in der Medizin (ÖGUM) guideline',
        providers: [{ name: 'Ultraschallkurse Wien', url: u, calendar: 'https://www.oegum.at/', verified: true }], countries: ['AT'], typicalLength: len,
        formatEvidence: { sourceUrl: u, quote: feeT || audience }, relatedCourses: [],
        notes: 'Hands-on ultrasound course in Vienna run to ÖGUM guidelines, listed in the ÖGUM course calendar. The organiser\'s page gives a reduced fee for doctors in training (Ärzt:innen in Ausbildung) and says the course can be submitted for ÖGUM and Austrian Medical Chamber (ÖÄK) certification. Taught in German.' });
    }
  }

  /* ================= American Burn Association: ABLS Live courses ================= */
  {
    const LIST = n => n === 1 ? 'https://www.ameriburn.org/events?category=abls' : `https://www.ameriburn.org/events?page=${n}&category=abls`;
    const PAGE = 'https://www.ameriburn.org/burn-care-team/education/advance-career/abls';
    const ST = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY' };
    const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    for (let n = 1; n <= 40; n++) {
      const u = LIST(n); if (!has(u)) continue;
      const L = lines(u);
      for (let i = 0; i < L.length; i++) {
        const t = L[i].match(/^Advanced Burn Life Support ?® \(ABLS\) Live\s*[–-]\s*(.+?),?\s+\d{1,2}\.\d{1,2}\.20\d\d$/);
        if (!t) continue;
        const dl = L.slice(i + 1, i + 4).find(x => /^Date: /.test(x)); if (!dl) { warn('abls: no date line for ' + L[i]); continue; }
        const dm = dl.match(/^Date: ([A-Z][a-z]+) (\d{1,2})(?: - (\d{1,2}))?, (20\d\d)$/); if (!dm) { warn('abls: date not read ' + dl); continue; }
        const start = iso(dm[4], MONTHS.indexOf(dm[1].toLowerCase()) + 1, dm[2]), end = iso(dm[4], MONTHS.indexOf(dm[1].toLowerCase()) + 1, dm[3] || dm[2]);
        const parts = t[1].split(/\s*,\s*/);
        if (parts.length < 2) { warn('abls: place not read ' + t[1]); continue; }
        const last = parts[parts.length - 1], CA_PROV = new Set(['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'ON', 'PE', 'QC', 'SK']);
        const stc = US_STATES.has(last.toUpperCase()) ? last.toUpperCase() : ST[last.toLowerCase()] || (CA_PROV.has(last) ? last : null);
        let cc = stc ? (CA_PROV.has(stc) ? 'CA' : 'US') : (COUNTRY.get(last.toLowerCase()) || null);
        if (!cc) { warn('abls: place not mapped ' + t[1]); continue; }
        const city = parts[0];
        sess({ id: slug('abls', city, start), courseId: 'abls', provider: 'American Burn Association (ABLS Live course site)', city, region: stc || cc, country: cc, start, end,
          src: u, quote: `${L[i]} | ${dl}`, sourceKind: 'American Burn Association ABLS course list (title with place, date line)', sourceRef: 'aba:' + slug(t[1], start),
          bookingUrlNote: 'ABA course list; each course page names its coordinator for registration' });
      }
    }
    if (used('abls')) course({ id: 'abls', name: 'Advanced Burn Life Support (ABLS) Live, American Burn Association', certifyingBody: 'American Burn Association',
      providers: [{ name: 'ABLS Live course sites (hospitals and burn centres) approved by the American Burn Association', url: PAGE, calendar: LIST(1), verified: true }],
      countries: countries('abls'), typicalLength: '1 day (some sites run it over two days)', formatEvidence: { sourceUrl: PAGE, quote: 'Physicians and nurses may also earn continuing education credit.' }, relatedCourses: [],
      notes: 'The American Burn Association\'s course on emergency burn care in the first 24 hours, taught in person (ABLS Live). ABA\'s page lists emergency physicians among the audience. Dates and places from the ABA course list; registration is through the coordinator named on each course page. Instructor courses are not included.' });
  }

  /* ================= ReAlive Würzburg: invasive emergency techniques ================= */
  {
    const MO = { januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
    const u = 'https://re-alive.de/kurse/erweiterte-notfallversorgung/invasive-notfalltechniken-kurs', id = 're-alive-invasive-emergency-techniques';
    if (need(u)) {
      const L = lines(u), aud = L[L.indexOf('Zielgruppe') + 1];
      for (let i = 0; i < L.length; i++) {
        if (L[i] !== 'Invasive Notfalltechniken' || !/^[A-ZÄÖÜ][a-zäöü]+ \d{1,2}, 20\d\d$/.test(L[i + 1] || '')) continue;
        const m = L[i + 1].match(/^(\S+) (\d{1,2}), (20\d\d)$/), start = iso(m[3], MO[m[1].toLowerCase()], m[2]);
        const blk = L.slice(i + 1, i + 10), pl = blk.find(x => /^Verfügbare Plätze: \d+$/.test(x)), fee = blk.find(x => /^€ [\d.]+,00 pro Person$/.test(x));
        const left = pl ? +pl.match(/\d+$/)[0] : null;
        sess({ id: slug(id, start), courseId: id, provider: 'ReAlive training centre, Würzburg', city: 'Würzburg', region: 'Bavaria', country: 'DE', venue: 'infosim base, Landsteinerstraße 4, Würzburg',
          start, end: start, languages: ['German'], seatsStatus: left == null ? null : left > 0 ? 'open' : 'full', ...(pl ? { availabilityText: pl } : {}),
          ...(fee ? { priceFrom: +fee.match(/€ ([\d.]+),00/)[1].replace('.', ''), currency: 'EUR' } : {}),
          src: u, quote: [L[i], L[i + 1], pl, fee].filter(Boolean).join(' | '), sourceKind: 'training centre\'s course page (dates, places, fee)' });
      }
      if (used(id)) course({ id, name: 'Invasive emergency techniques (one-day course), ReAlive Würzburg', providers: [{ name: 'ReAlive training centre, Würzburg', url: u, verified: true }],
        countries: ['DE'], typicalLength: '1 day', formatEvidence: { sourceUrl: u, quote: aud }, relatedCourses: [],
        notes: 'A one-day hands-on course in invasive emergency techniques at a simulation training centre in Würzburg; the course page lists doctors first in its target group (Zielgruppe). Taught in German.' });
    }
  }

  /* ================= Flörke Med: critical care and emergency ultrasound courses ================= */
  {
    const u = 'https://www.floerke-med.de/kursangebot/';
    const T = { 'Critical Care Ultrasound Kurs': ['floerke-critical-care-ultrasound', 'Critical care ultrasound course (FoCUS, MOPOCUS; WINFOCUS-recognised), Flörke Med', '3 days'],
      'Notfallsonographie Kurs': ['floerke-emergency-ultrasound', 'Emergency ultrasound course (Notfallsonographie; WINFOCUS-recognised), Flörke Med', '2 days'] };
    if (need(u)) {
      const L = lines(u), aud = L.find(x => /^Mit unseren Fortbildungskursen möchten wir Ärzt:innen/.test(x)), rec = L.find(x => /^Alle Kurse sind von WINFOCUS/.test(x));
      for (let i = 0; i < L.length; i++) {
        const t = T[L[i]]; if (!t) continue;
        const m = (L[i + 1] || '').match(/^(\d\d)\.(\d\d)\. – (\d\d)\.(\d\d)\. ?(20\d\d)(.*)$/), city = L[i + 2], st = L[i + 3];
        if (!m || !/^(Bielefeld|Hannover|Traunstein|Nürnberg)$/.test(city)) { warn('floerke: row not read ' + L.slice(i, i + 4).join(' / ')); continue; }
        const start = iso(m[5], +m[2], +m[1]), end = iso(m[5], +m[4], +m[3]);
        sess({ id: slug(t[0], city, start), courseId: t[0], provider: 'Flörke Med (Bad Salzuflen)', city, region: 'DE', country: 'DE', start, end, languages: ['German'],
          seatsStatus: /Warteliste/.test(st) ? 'waitlist' : /Zur Buchung/.test(st) ? 'open' : null, ...(m[6].trim() ? { sessionNote: 'Course days as the page states them: ' + m[6].trim() } : {}),
          ...(t[0] === 'floerke-critical-care-ultrasound' ? { priceFrom: 1200, currency: 'EUR', priceNote: '1.200 € pro Person (für alle drei Tage)' } : {}),
          src: u, quote: [L[i], L[i + 1], city, ...(t[0] === 'floerke-critical-care-ultrasound' ? ['1.200 € pro Person (für alle drei Tage)'] : [])].join(' | '), sourceKind: 'organiser\'s course table (title, dates, city, booking status)' });
      }
      for (const [, [id, name, len]] of Object.entries(T)) if (used(id)) course({ id, name, providers: [{ name: 'Flörke Med', url: u, verified: true }], countries: ['DE'], typicalLength: len,
        formatEvidence: { sourceUrl: u, quote: aud }, relatedCourses: [],
        notes: 'Hands-on point-of-care ultrasound course for doctors in acute, intensive and emergency medicine (the organiser\'s page names them as its audience), run in Bielefeld, Hannover, Traunstein and Nürnberg. The page says the courses are recognised by WINFOCUS and by the DGAI. Taught in German.' });
    }
  }

  /* ================= Ortenau Klinikum: Rescue Lab NASim25 (emergency physician simulation course) ================= */
  {
    const u = 'https://notfall.ortenau-klinikum.de/department-notfallmedizin/rescue-lab-nasim25/', id = 'ortenau-nasim25';
    const MO = { januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
    if (need(u)) {
      const L = lines(u), aud = L.find(x => /^Unser Kurs richtet sich an/.test(x));
      for (const x of L) {
        const m = x.match(/^(\d\d)\.–(\d\d)\. ([A-Za-zä]+) (20\d\d) &middot; Offenburg &middot; ([\d.]+) &euro; &middot; (.+)$/); if (!m) continue;
        const mo = MO[m[3].toLowerCase()]; if (!mo) continue;
        sess({ id: slug(id, m[4], mo, m[1]), courseId: id, provider: 'Ortenau Klinikum, Department of Emergency Medicine (Rescue Lab)', city: 'Offenburg', region: 'Baden-Württemberg', country: 'DE',
          start: iso(m[4], mo, m[1]), end: iso(m[4], mo, m[2]), languages: ['German'], priceFrom: +m[5].replace('.', ''), currency: 'EUR', seatsStatus: /geöffnet|ge&ouml;ffnet/.test(m[6]) ? 'open' : null,
          src: u, quote: x, sourceKind: 'organiser\'s course page (dates, place, fee, registration status)' });
      }
      if (used(id)) course({ id, name: 'NASim25 emergency physician simulation course (Rescue Lab), Ortenau Klinikum Offenburg', providers: [{ name: 'Ortenau Klinikum, Offenburg', url: u, verified: true }],
        countries: ['DE'], typicalLength: '3 days', formatEvidence: aud ? { sourceUrl: u, quote: aud } : undefined, relatedCourses: [],
        notes: 'A three-day simulation course for doctors working towards the German additional qualification in emergency medicine (Zusatzbezeichnung Notfallmedizin): realistic emergency-physician call-outs with actors and emergency services. Taught in German.' });
    }
  }

  /* ================= FranziskusSIM Münster ================= */
  {
    const B = 'https://www.sfh-muenster.de/fachbereiche-kompetenzen/fachuebergreifende-kompetenzen/simulationszentrum-franziskussim/unsere-angebote/fortbildungsangebote/';
    /* introductory intensive care course: in-person week plus integrated practice day (the live-webinar version is left out) */
    { const u = B + 'einfuehrungskurs-intensivmedizin', id = 'muenster-intro-intensive-care';
      if (need(u)) {
        const L = lines(u), aud = L.find(x => /^Zielgruppe Der Kurs richtet sich an Ärztinnen und Ärzte/.test(x));
        for (let i = 0; i < L.length; i++) {
          if (!/^Kurs \d\/20\d\d$/.test(L[i]) || L[i + 2] !== 'Präsenzkurs') continue;
          const a = L[i + 1].match(/^(\d\d)\.(\d\d)\. - (\d\d)\.(\d\d)\.(20\d\d)$/), b = (L[i + 4] || '').match(/^(\d\d)\.(\d\d)\.(20\d\d)$/);
          if (!a || !b || L[i + 5] !== 'Integrierter Praxistag') continue;
          const start = iso(a[5], +a[2], +a[1]), end = iso(b[3], +b[2], +b[1]);
          sess({ id: slug(id, start), courseId: id, provider: 'FranziskusSIM simulation centre, St. Franziskus-Hospital Münster', city: 'Münster', region: 'North Rhine-Westphalia', country: 'DE',
            venue: 'St. Franziskus-Hospital Münster (Marienhaus and Simulationszentrum FranziskusSIM)', start, end, languages: ['German'], priceFrom: 990, currency: 'EUR', priceNote: 'external participants, in-person course with practice day',
            src: u, quote: [L[i], L[i + 1], 'Präsenzkurs', L[i + 4], 'Integrierter Praxistag', '990,00 € für externe Teilnehmende'].join(' | '), sourceKind: 'hospital simulation centre\'s course page' });
        }
        if (used(id)) course({ id, name: 'Münster introductory course in intensive care medicine (Münsteraner Einführungskurs Intensivmedizin)', providers: [{ name: 'St. Franziskus-Hospital Münster, FranziskusSIM', url: u, verified: true }],
          countries: ['DE'], typicalLength: '5 days plus a practice day', formatEvidence: aud ? { sourceUrl: u, quote: aud } : undefined, relatedCourses: [],
          notes: 'Five-day introduction to intensive care medicine for doctors starting in intensive and emergency medicine, with an integrated simulation practice day. A live-webinar version also runs; only the in-person version is listed. Taught in German.' });
      } }
    /* paediatric anaesthesia compact seminar: e-learning, then a practice day in the simulation centre */
    { const u = B + 'kinderanaesthesie-kompaktseminar', id = 'muenster-paediatric-anaesthesia-compact';
      if (need(u)) {
        const L = lines(u), aud = L.find(x => /^Zielgruppe Der Kurs richtet sich an angehende sowie erfahrene Fachärzt:innen der Anästhesie/.test(x));
        for (let i = 0; i < L.length; i++) {
          if (!/^Kurs \d\/20\d\d$/.test(L[i])) continue;
          const j = L.slice(i + 1, i + 6).findIndex(x => /^\d\d\.\d\d\.20\d\d$/.test(x)); if (j < 0) continue;
          const dl = L[i + 1 + j]; if (L[i + 2 + j] !== 'Praxistag') continue;
          const m = dl.match(/^(\d\d)\.(\d\d)\.(20\d\d)$/), start = iso(m[3], +m[2], +m[1]);
          sess({ id: slug(id, start), courseId: id, provider: 'FranziskusSIM simulation centre, St. Franziskus-Hospital Münster', city: 'Münster', region: 'North Rhine-Westphalia', country: 'DE',
            venue: 'Simulationszentrum FranziskusSIM, St. Franziskus-Hospital Münster', start, end: start, languages: ['German'],
            sessionNote: 'E-learning phase first, then the practice day in the simulation centre', src: u, quote: [L[i], dl, 'Praxistag'].join(' | '), sourceKind: 'hospital simulation centre\'s course page' });
        }
        if (used(id)) course({ id, name: 'Paediatric anaesthesia compact seminar (e-learning and simulation practice day), FranziskusSIM Münster', providers: [{ name: 'St. Franziskus-Hospital Münster, FranziskusSIM', url: u, verified: true }],
          countries: ['DE'], typicalLength: 'e-learning plus 1 practice day', formatEvidence: aud ? { sourceUrl: u, quote: aud } : undefined, relatedCourses: [],
          notes: 'Blended course on anaesthesia for children for trainee and specialist anaesthetists (and anaesthesia nurses): preparatory e-learning, then a hands-on simulation day in Münster. Taught in German.' });
      } }
  }

  /* ================= ISUOG approved courses (in person, city on the page) ================= */
  {
    const u = 'https://www.isuog.org/event/advanced-course-on-gynecological-ultrasound.html', id = 'isuog-approved-advanced-gynaecological-ultrasound-malmo';
    if (need(u)) {
      const L = lines(u), d = L.find(x => x === 'Date: 25th-29th January 2027'), v = L.find(x => /^Venue: Malm(?:ö|&ouml;), SWEDEN, Skane University Hospital/.test(x)), aud = L.find(x => /^The course is suitable for: Specialists in obstetrics and gynecology/.test(x));
      if (d && v) {
        sess({ id: slug(id, '2027-01-25'), courseId: id, provider: 'Skåne University Hospital (ISUOG approved course)', city: 'Malmö', region: 'SE', country: 'SE', venue: 'Skåne University Hospital, Medicinskt Konferenscentrum (MKC)',
          start: '2027-01-25', end: '2027-01-29', src: u, quote: [d, v.match(/^Venue: .*?Skane University Hospital/)[0], 'This is an ISUOG approved course organised by the Skane University Hospital.'].join(' | '), sourceKind: 'ISUOG event page for an approved course (date, venue)' });
        course({ id, name: 'Advanced course on gynaecological ultrasound (ISUOG approved), Skåne University Hospital, Malmö', certifyingBody: 'International Society of Ultrasound in Obstetrics and Gynecology (ISUOG), approved course',
          providers: [{ name: 'Skåne University Hospital', url: u, verified: true }], countries: ['SE'], typicalLength: '5 days', formatEvidence: aud ? { sourceUrl: u, quote: aud } : undefined, relatedCourses: [],
          notes: 'An ISUOG-approved advanced course in gynaecological ultrasound for specialists in obstetrics and gynaecology, held at Skåne University Hospital in Malmö. Dates and venue from ISUOG\'s event page.' });
      } else warn('isuog malmo: lines not found');
    }
  }

  return { courses, sessions };
};
