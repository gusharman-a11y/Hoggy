'use strict';
/* Courses wave 18 (1 Dec 2026): course sessions read from providers' own pages and calendars (DGK Akademie annual programme PDF, KACPR course schedule in Korea, and others; see courses18-groups.js). Courses only: no conference rows.
   Input: a drafts module (tools/courses/x10/courses18-groups.js: ({ lines, pageText, has, html, today, warn }) => drafts) returning
     courses:     [ catalogue entries (check-courses schema) ]
     sessions:    [ { ...session fields..., sourceUrl, datesQuote } ]
   and a page cache (DIR/index.tsv: <url>\t<file>\t<final url>, written by tools/courses/x10/cache-fetch.js, which reads through
   tools/courses/http.js: robots.txt honoured, >= 3 s per host, generic User-Agent, https only, bot walls skipped).
   Every quote (pieces joined with " | " must each be on the page) is checked against the cached page text; a row whose quote is not
   on its page is dropped and listed. Nothing is fetched here and nothing is invented: rows carry only what the page says.
   Writes data/courses/sources/courses18.{catalogue,sessions}.json.
   Usage: node tools/courses/x10/courses18-build.js --cache DIR [--drafts FILE] [--today YYYY-MM-DD] [--keep-unread] */
const fs = require('node:fs'), path = require('node:path');
const { text } = require('../util');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const ROOT = path.join(__dirname, '..', '..', '..');
const cacheDir = arg('--cache'), today = arg('--today') || new Date().toISOString().slice(0, 10);
if (!cacheDir) { console.error('need --cache DIR'); process.exit(2); }
const idx = new Map();
for (const l of fs.readFileSync(path.join(cacheDir, 'index.tsv'), 'utf8').trim().split('\n')) {
  const [u, f, fin] = l.split('\t'); const file = path.isAbsolute(f) ? f : path.join(cacheDir, f);
  if (fs.existsSync(file)) { idx.set(u, file); if (fin && !idx.has(fin)) idx.set(fin, file); } /* a page is also found by the address it was read from */
}
const norm = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const flat = new Map();
const pageText = u => { if (!flat.has(u)) { const f = idx.get(u); flat.set(u, f ? norm(text(fs.readFileSync(f, 'utf8')).split('\n').join(' ')) : null); } return flat.get(u); };
const bad = [];
const lines = u => { const f = idx.get(u); return f ? text(fs.readFileSync(f, 'utf8')).split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean) : []; };
const drafts = require(path.resolve(arg('--drafts') || path.join(__dirname, 'courses18-groups.js')))({ lines, pageText, has: u => idx.has(u), html: u => (idx.has(u) ? fs.readFileSync(idx.get(u), 'utf8') : ''), file: u => idx.get(u) || null, today, warn: m => bad.push(m) });
function onPage(u, q, what) {
  const t = pageText(u);
  if (t == null) { bad.push(`${what}: no cached page ${u}`); return false; }
  const miss = String(q).split(' | ').filter(p => !t.includes(norm(p)));
  if (miss.length) { bad.push(`${what}: quote not on page ${u}: ${miss[0].slice(0, 90)}`); return false; }
  return true;
}
const sessions = [];
for (const s of drafts.sessions || []) {
  if (!onPage(s.sourceUrl, s.datesQuote, s.id)) continue;
  if (s.end < today) continue;
  sessions.push({ variant: 'full', venue: null, endInferred: false, priceFrom: null, currency: null, seatsStatus: null, bookingUrl: s.sourceUrl, ...s, datesQuote: s.datesQuote.slice(0, 200), lastVerified: today, datesConfirmed: true });
}
/* a run that is already a conference row (data/conferences.js) is not repeated as a course session (validate-data.js rule) */
{
  const CD = require('../../course-dupes'), vm = require('node:vm'), box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'conferences.js'), 'utf8'), box);
  const index = CD.buildIndex({ sessions, courses: drafts.courses || [] }), clash = new Set();
  for (const c of box.window.HOGGY_CONFERENCES || []) { const m = CD.sessionMatch(c, index); if (m) { clash.add(m.session.id); bad.push(`${m.session.id}: already a conference row (${c.id}), left out`); } }
  for (let i = sessions.length - 1; i >= 0; i--) if (clash.has(sessions[i].id)) sessions.splice(i, 1);
}
/* courses wave 19: --keep-unread, a partial rebuild as in courses14-build.js: rows already in courses18.sessions.json whose source page is
   not in this cache are kept unchanged (while they have not finished and no re-read row has the same id, or the same course, variant,
   start and city); course types not re-read are kept as they were. */
const SRC = n => path.join(ROOT, 'data', 'courses', 'sources', `courses18.${n}.json`);
const prevCat = process.argv.includes('--keep-unread') && fs.existsSync(SRC('catalogue')) ? JSON.parse(fs.readFileSync(SRC('catalogue'), 'utf8')).courses : null;
let kept = 0;
if (prevCat) {
  const nk = s => [s.courseId, s.variant || 'full', s.start, String(s.city).toLowerCase()].join('|');
  const ids = new Set(sessions.map(s => s.id)), keys = new Set(sessions.map(nk));
  for (const s of JSON.parse(fs.readFileSync(SRC('sessions'), 'utf8')).sessions)
    if (!idx.has(s.sourceUrl) && s.end >= today && !ids.has(s.id) && !keys.has(nk(s))) { sessions.push(s); kept++; }
}
const used = new Set(sessions.map(s => s.courseId));
const draftIds = new Set((drafts.courses || []).map(c => c.id));
const courses = (drafts.courses || []).concat(prevCat ? prevCat.filter(c => !draftIds.has(c.id)) : []).filter(c => used.has(c.id)).map(c => {
  if (prevCat && !draftIds.has(c.id)) return c; /* kept as it was: not re-read this run */
  const o = { cpdHours: 0, verified: true, cpdNote: 'check provider', ...c, lastVerified: today };
  const prev = prevCat && prevCat.find(p => p.id === c.id);
  if (o.formatEvidence && !idx.has(o.formatEvidence.sourceUrl) && prev && prev.formatEvidence && prev.formatEvidence.sourceUrl === o.formatEvidence.sourceUrl) o.formatEvidence = prev.formatEvidence;
  else if (o.formatEvidence && !onPage(o.formatEvidence.sourceUrl, o.formatEvidence.quote, c.id + ' formatEvidence')) delete o.formatEvidence;
  else if (o.formatEvidence) o.formatEvidence.lastVerified = today;
  if (!o.formatEvidence && prev && prev.formatEvidence && !idx.has(prev.formatEvidence.sourceUrl)) o.formatEvidence = prev.formatEvidence;
  if (prev && Array.isArray(prev.providers) && Array.isArray(o.providers)) for (const pv of prev.providers) if (!o.providers.some(x => x.name === pv.name)) o.providers.push(pv);
  if (prevCat) o.countries = [...new Set(sessions.filter(s => s.courseId === c.id).map(s => s.country))].sort();
  return o;
});
const note = 'Courses wave 18 (1 Dec 2026): course sessions read from providers\' own pages (tools/courses/x10/courses18-build.js).';
fs.writeFileSync(path.join(ROOT, 'data', 'courses', 'sources', 'courses18.catalogue.json'), JSON.stringify({ generated: today, note, courses }, null, 1) + '\n');
fs.writeFileSync(path.join(ROOT, 'data', 'courses', 'sources', 'courses18.sessions.json'), JSON.stringify({ generated: today, note, sessions }, null, 1) + '\n');
for (const b of bad) console.error('drop ' + b);
console.log(`course types ${courses.length}, sessions ${sessions.length}${prevCat ? ` (${kept} kept from the last build, not re-read)` : ''}, dropped ${bad.length}`);
