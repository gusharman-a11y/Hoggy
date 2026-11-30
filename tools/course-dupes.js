'use strict';
/* dedupe-2026-12: a course date lives in data/courses/sessions.json (canonical). A conference row that is the same course
   session (same start, same country, same city, matching course-name tokens) counts it twice.
   - sessionMatch(row, index): the course session a conference row duplicates, or null. Used by tools/merge-shards.js
     (warns on new rows; --fail-on-course-dupes exits 1) and tools/validate-data.js (warning on served rows).
   - looksLikeCourse(row): the conservative rule behind listing: "course" (data/shards/fix-kind-course.json is the reviewed list).
     The field is `listing`, not `kind`: app.js reads kind === "course" as an event built from a course session.
   Rule, matching: start equal; country code equal; city equal or one contains the other after folding accents and a few
   spellings (München = Munich); of the row's name tokens (minus the "(City, date)" tail, years, college names and filler
   words) at least 60% are in the session's course name + course title + variant; and the variant words that tell runs
   apart (instructor, reverification, GI / vascular, module II ...) are on both sides or neither. Translated names
   (BDI Sonografie Grundkurs = DEGUM Grundkurs at the BDI) are not caught: those go in a fix shard by hand. */
const fs = require('node:fs'), path = require('node:path');

const ALIAS = { munchen: 'munich', muenchen: 'munich', bahgad: 'baghdad', nurnberg: 'nuremberg', nuernberg: 'nuremberg', koln: 'cologne', koeln: 'cologne', wien: 'vienna' };
const fold = s => String(s == null ? '' : s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const cityKey = s => { const x = fold(s).replace(/[^a-z]/g, ''); return ALIAS[x] || x; };
const sameCity = (a, b) => { a = cityKey(a); b = cityKey(b); return !!(a && b && (a === b || a.includes(b) || b.includes(a))); };
const STOP = new Set('rcs england royal college of surgeons the and course courses kurs for in provider uk rcsed edinburgh rcpsg rcgp sam rcophth session a to with day one two full regional skills masterclass at programme program fur der die und'.split(' '));
const MARK = ['instructor', 'reverification', 'recertification', 'refresher', 'parathyroid', 'thyroid', 'vascular', 'gi', 'atnc', 'lumbar', 'joint', 'ii', 'virtual'];
const stripTail = n => String(n || '').replace(/\s*\([^()]*\b(19|20)\d\d\)\s*$/, '');
const tokens = s => new Set((fold(s).match(/[a-z0-9]+/g) || []).filter(t => !STOP.has(t) && !/^((19|20)\d\d|\d+e?)$/.test(t)));

function loadCourses(root) {
  const dir = path.join(root, 'data', 'courses'), rd = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
  const ses = rd('sessions.json'), cat = rd('catalogue.json');
  return { sessions: (ses && ses.sessions) || [], courses: (cat && cat.courses) || [] };
}
/* sessions by start date, each with the text its course is known by */
function buildIndex({ sessions, courses }) {
  const name = new Map(courses.map(c => [c.id, c.name || ''])), byStart = new Map(), byId = new Map();
  for (const s of sessions) {
    const e = { s, toks: tokens([name.get(s.courseId) || '', s.courseTitle || '', String(s.variant || '').replace(/-/g, ' ')].join(' ')) };
    (byStart.get(s.start) || byStart.set(s.start, []).get(s.start)).push(e); byId.set(s.id, s);
  }
  return { byStart, byId };
}
/* best matching session for one conference row: { session, score } or null */
function sessionMatch(row, index) {
  const L = index.byStart.get(row.start); if (!L) return null;
  const a = tokens(stripTail(row.name)); if (!a.size) return null;
  let best = null;
  for (const { s, toks } of L) {
    if (s.country !== row.countryCode || !sameCity(row.city, s.city)) continue;
    let n = 0; for (const t of a) if (toks.has(t)) n++;
    const score = n / a.size;
    if (score < 0.6 || MARK.some(m => a.has(m) !== toks.has(m))) continue;
    if (!best || score > best.score) best = { session: s, score: Math.round(score * 100) / 100 };
  }
  return best;
}

/* listing: "course" rule. A listing title that names one dated run, "(City, 3 Dec 2026)" or "(City, Feb 2027)", whose name has a
   course word or a course acronym, and no meeting word before the tail. AU/NZ rows are left alone (reviewed separately). */
const MON = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*';
const DATE_TAIL = new RegExp('\\(([^()]*,\\s*)?(\\d{1,2}(\\s*[-–]\\s*\\d{1,2})?\\s+)?' + MON + '\\.?\\s+20\\d\\d\\)\\s*$');
const COURSE_WORD = /\b(course|courses|\w*kurs|\w*kurse|\w*kursus|\w*kurset|workshop|certificate|cadaver lab|sign-off|training|simulation|skills|bootcamp|boot camp|module|modul|provider|instructor|reverification|recertification|dissection|hands-on|cours|curso|corso|atelier|seminar|seminario)\b/i;
const COURSE_ACRONYM = /\b(ATLS|ALS|APLS|EPALS|PALS|EPILS|NLS|ILS|BLS|ACLS|PHTLS|CCrISP|IMPACT|NOTSS|FAMUS|BSS|ETC|GIC|MOET|PROMPT|STaR|ATNC|DSTS|PERT|SSET|HEST|ASSET|POCUS)\b/;
const MEETING_WORD = /\b(conference|congress|kongress|congrès|congreso|congresso|symposium|symposia|summit|meeting|tagung|jahrestagung|forum|annual|scientific|update|updates|day|days|journée|journées|jornada|jornadas|giornata|expo|week|woche|series|lecture|grand rounds|webinar|festival|retreat|convention|colloquium)\b/i;
function looksLikeCourse(row) {
  const n = String(row.name || '');
  if (!DATE_TAIL.test(n) || MEETING_WORD.test(n.replace(/\s*\([^)]*\)\s*$/, ''))) return false;
  return COURSE_WORD.test(n) || COURSE_ACRONYM.test(n);
}
const LISTINGS = new Set(['conference', 'course']);

module.exports = { loadCourses, buildIndex, sessionMatch, looksLikeCourse, sameCity, tokens, LISTINGS };
