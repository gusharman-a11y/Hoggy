/* Search: the words typed, matched field by field (improve backlog item 1). Shared by the app (Discover, Home search,
   the course list) and tests/search.test.js. Pure functions, no I/O.
   - The query is split into words; every word must match some field of a row: name (or an acronym in it), organiser
     (or its initials), specialty, city, state, country, year or month, tags, blurb.
   - Words under 5 letters match whole words only ("ACEM" never matches "replacement"); longer words also match the
     start of a word ("cardio" finds "Cardiology"); a one-letter slip is forgiven on specialty and city ("cardiolgy").
   - Rank: whole-word hit in the name, an acronym or the specialty ("cardiology" is about the event, so a Cardiology row
     ranks with one named "Cardiology"), then organiser, then city, state or country, then year and month, then blurb.
     A year or month counts as a date wherever it is written. Ties: the doctor's country, then Australia and New Zealand, then the doctor's specialty, then the soonest.
   - Nothing found: the weakest word is dropped and the rest are shown, with the words used ("No exact match"). */
(function (root) {
'use strict';
const STOP = new Set(['the', 'of', 'and', 'in', 'at', 'for', 'on', 'a', 'an', 'to', 'near', 'with', 'by']);
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MON3 = MONTHS.map(m => m.slice(0, 3));
/* same spelling on both sides: US to Australian */
const US = { pediatr: 'paediatr', anesth: 'anaesth', gynec: 'gynaec', hematol: 'haematol', orthoped: 'orthopaed', tumor: 'tumour', esophag: 'oesophag', center: 'centre' };
const spell = s => s.replace(/pediatr|anesth|gynec|hematol|orthoped|tumor|esophag|center/g, m => US[m]);
const ascii = s => /[^\x00-\x7f]/.test(s) ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s;
/* "women's" = "women’s" = "womens"; "O&G" = "O & G" (one word, mapped below) */
const norm = s => spell(ascii(String(s == null ? '' : s)).toLowerCase().replace(/['\u2018\u2019`]/g, '').replace(/\bo\s*&\s*g\b/g, 'obgyn').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim());
const words = s => { const n = norm(s); return n ? n.split(' ') : []; };
/* one query word, its other spellings or phrases (each a list of words that must appear together in the name or organiser) */
const SYN = {
  asm: [['annual', 'scientific', 'meeting']], ski: [['skiing'], ['snow']], skiing: [['ski'], ['snow']], snow: [['ski'], ['skiing']],
  uk: [['united', 'kingdom']], usa: [['united', 'states']], us: [['united', 'states']], nz: [['new', 'zealand']], uae: [['united', 'arab', 'emirates']],
};
/* Everyday words for a specialty (F5): such a word scores as the specialty itself. A row of that specialty scores like a
   name hit; a row whose name or organiser says the specialty in full (any of `say`) a little less; the short word found
   anywhere else (a "Derm/ID/Psych" course title) far less, so the specialty comes first. */
const SPEC_WORDS = [ /* [specialty, everyday words, what says it in full (| between)] */
  ['Anaesthesia', 'anaesthetics anaesthetic anaes anaesthesia anaesthesiology', 'anaesthesia|anaesthetics|anaesthetic|anaesthesiology|anaesthetists'],
  ['Dermatology', 'derm derms', 'dermatology'], ['Psychiatry', 'psych', 'psychiatry|psychiatric'],
  ['Paediatrics', 'paeds peds paed', 'paediatrics|paediatric'], ['Obstetrics & Gynaecology', 'obs gynae gyn obgyn og', 'obstetrics|gynaecology|obstetric|gynaecological'],
  ['Haematology', 'haem heme', 'haematology'], ['Rheumatology', 'rheum rheumy', 'rheumatology'], ['Geriatrics', 'geri geris', 'geriatrics|geriatric'],
  ['Orthopaedics', 'ortho orthos', 'orthopaedics|orthopaedic'], ['Ophthalmology', 'ophthal ophth eyes', 'ophthalmology|ophthalmic'],
  ['Critical Care', 'icu', 'intensive care|critical care'], ['Emergency Medicine', 'ed', 'emergency'], ['General Practice', 'gp gps', 'general practice'],
  ['Otolaryngology (ENT)', 'ent', 'otolaryngology'],
];
const SPEC_OF = new Map(); for (const [spec, w, say] of SPEC_WORDS) for (const x of w.split(' ')) SPEC_OF.set(x, { spec, say: say.split('|') });
/* short words that are common words in other languages ("als", "der", "die"): in a name they count only as a capitalised
   acronym ("ALS2", "Adult ALS"), never as the German "als" (F7) */
const FOREIGN = new Set('als der die das den des dem und von mit zur zum fur les los las del della dei una uno ein eine het een van voor och med til per sur aux con'.split(' '));
/* Australian states: from the city when known, else from the map pin */
const AU_STATES = { NSW: 'new south wales', VIC: 'victoria', QLD: 'queensland', WA: 'western australia', SA: 'south australia', TAS: 'tasmania', ACT: 'australian capital territory', NT: 'northern territory' };
const AU_CITY = { sydney: 'NSW', newcastle: 'NSW', wollongong: 'NSW', kingscliff: 'NSW', thredbo: 'NSW', bowral: 'NSW', 'byron bay': 'NSW', 'port macquarie': 'NSW', 'coffs harbour': 'NSW', 'hunter valley': 'NSW', 'blue mountains': 'NSW',
  melbourne: 'VIC', geelong: 'VIC', lorne: 'VIC', ballarat: 'VIC', bendigo: 'VIC', 'mornington peninsula': 'VIC', 'yarra valley': 'VIC', 'falls creek': 'VIC', 'mount buller': 'VIC',
  brisbane: 'QLD', 'gold coast': 'QLD', 'sunshine coast': 'QLD', mooloolaba: 'QLD', noosa: 'QLD', cairns: 'QLD', townsville: 'QLD', 'sanctuary cove': 'QLD', 'port douglas': 'QLD', 'hamilton island': 'QLD', 'queensland city not stated': 'QLD',
  perth: 'WA', broome: 'WA', fremantle: 'WA', 'margaret river': 'WA', adelaide: 'SA', hahndorf: 'SA', barossa: 'SA', 'mclaren vale': 'SA',
  hobart: 'TAS', launceston: 'TAS', canberra: 'ACT', darwin: 'NT', 'alice springs': 'NT', uluru: 'NT' };
function auState(c) {
  if (!c) return '';
  if (c.state && AU_STATES[c.state]) return c.state;
  const k = norm(c.city); if (AU_CITY[k]) return AU_CITY[k];
  const lat = +c.lat, lng = +c.lng; if (!isFinite(lat) || !isFinite(lng) || (!lat && !lng)) return '';
  if (lat < -39.2) return 'TAS';
  if (lng < 129) return 'WA';
  if (lat > -26 && lng < 138) return 'NT';
  if (lng < 141) return 'SA';
  if (lat > -35.95 && lat < -35.1 && lng > 148.75 && lng < 149.4) return 'ACT';
  if (lat > -29 || (lat > -28.3 && lng > 152)) return 'QLD';
  if (lat < -34 && (lng < 148 || lat < -36.5)) return 'VIC';
  return 'NSW';
}
const COUNTRY_ALIAS = { GB: 'uk britain england scotland wales', US: 'usa america', AU: 'aus oz', NZ: 'aotearoa', AE: 'uae', KR: 'korea', CZ: 'czech republic' };
const CC_NAME = { AU: 'australia', NZ: 'new zealand', GB: 'united kingdom', US: 'united states', CA: 'canada', IE: 'ireland', SG: 'singapore' };
/* initials of the significant words: "Australasian College for Emergency Medicine" -> "acem" */
const initials = s => { const w = words(s).filter(x => !STOP.has(x) && !/^\d/.test(x)); return w.length >= 3 ? w.map(x => x[0]).join('') : ''; };
/* the acronyms written in a name: "(APLS)", "ESC Congress", "RANZCOG ASM" */
const acronyms = s => { const a = (String(s || '').match(/\b[A-Z][A-Za-z0-9]*[A-Z0-9]\b/g) || []).filter(x => x.replace(/[^A-Z]/g, '').length >= 2 && x.length <= 10).map(x => norm(x)); return a.concat(a.map(x => (x.match(/^([a-z]{2,})\d+$/) || [])[1]).filter(Boolean)); }; /* "ALS2" is also "als" */

const W = { name: 100, org: 60, spec: 100, place: 40, time: 30, tags: 30, blurb: 10 };
const IDX = new WeakMap();
const set = a => new Set(a.filter(Boolean));
function indexOf(c) {
  let x = IDX.get(c); if (x) return x;
  const st = c.countryCode === 'AU' ? auState(c) : '', months = new Set(), years = new Set();
  for (const d of [c.start, c.end]) if (/^\d{4}-\d{2}/.test(d || '')) { years.add(d.slice(0, 4)); const m = +d.slice(5, 7) - 1; months.add(MONTHS[m]); months.add(MON3[m]); }
  const cc = c.countryCode || '';
  x = {
    name: set(words(c.name).concat(acronyms(c.name))), acr: set(acronyms(c.name).concat(acronyms(c.organiser))), specName: c.specialty || '',
    nameStr: ' ' + words(c.name).join(' ') + ' ',
    org: set(words(c.organiser).concat(initials(c.organiser), acronyms(c.organiser))),
    orgStr: ' ' + words(c.organiser).join(' ') + ' ',
    spec: set(words(c.specialty)),
    city: set(words(c.city).concat(norm(c.city))),
    place: set(words(c.country).concat(cc.toLowerCase(), words(COUNTRY_ALIAS[cc] || ''), words(CC_NAME[cc] || ''), st ? [st.toLowerCase()].concat(words(AU_STATES[st])) : [], words(c.region || ''), words(c.places || ''))),
    time: set([...years, ...months]),
    tags: set([].concat(...(c.tags || []).map(t => words(t)), (c.tags || []).includes('ski') ? ['skiing', 'snow'] : [])),
    blurb: set(words(c.blurb)),
  };
  IDX.set(c, x); return x;
}
/* at most one edit (insert, delete, change, swap) between a and b */
function oneEdit(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
/* how well one query word matches a field: 1 whole word, .8 start of a word, .5 one slip (typo fields only), 0 none */
function hit(fieldSet, w, typo) {
  typo = typo && TYPO.on;
  if (fieldSet.has(w)) return 1;
  if (w.length < 5) return 0;
  let top = 0;
  for (const f of fieldSet) {
    if (f.length > w.length && f.startsWith(w)) return 0.8;
    if (typo && !top && f.length >= 4 && oneEdit(w, f)) top = 0.5;
  }
  return top;
}
/* the highest score of one query word on a row (0: no match) */
/* typo help is on only for a word that matches nothing as typed (rank() decides per word) */
const TYPO = { on: false };
const fieldScore = (x, w) => Math.max(W.name * hit(x.name, w), W.org * hit(x.org, w), W.spec * hit(x.spec, w, true), W.place * Math.max(hit(x.city, w, true), hit(x.place, w)), W.time * hit(x.time, w), W.tags * hit(x.tags, w), W.blurb * hit(x.blurb, w));
/* a year or a month name counts as a date, wherever it is written ("Cardiology 2027" is not a better name match) */
const DATEWORD = new Set(MONTHS.concat(MON3));
function wordScore(x, w) {
  if (/^(19|20)\d\d$/.test(w) || DATEWORD.has(w)) return W.time * hit(x.time, w);
  if (FOREIGN.has(w)) return Math.max(x.acr.has(w) ? W.name : 0, W.spec * hit(x.spec, w), W.place * hit(x.place, w));
  const sp = SPEC_OF.get(w);
  if (sp) {
    if (x.specName === sp.spec) return W.spec;
    const said = sp.say.some(p => p.includes(' ') ? x.nameStr.includes(' ' + p + ' ') || x.orgStr.includes(' ' + p + ' ') : x.name.has(p) || x.org.has(p));
    return said ? W.spec - 10 : Math.min(fieldScore(x, w), W.time) / 3;
  }
  let s = fieldScore(x, w);
  for (const alt of SYN[w] || []) {
    if (alt.length > 1) { const p = ' ' + alt.join(' ') + ' '; if (x.nameStr.includes(p)) s = Math.max(s, W.name); else if (x.orgStr.includes(p)) s = Math.max(s, W.org); else if (alt.every(a => x.place.has(a))) s = Math.max(s, W.place); }
    else s = Math.max(s, fieldScore(x, alt[0]));
  }
  return s;
}
/* the query as words: stop words dropped, duplicates once */
function parse(q) { const out = []; for (const w of words(q)) if (!STOP.has(w) && !out.includes(w)) out.push(w); return out; }
function scoreRow(c, ws, fuzzy) { const x = indexOf(c); let t = 0; for (let i = 0; i < ws.length; i++) { TYPO.on = fuzzy[i]; const s = wordScore(x, ws[i]); TYPO.on = false; if (!s) return 0; t += s; } return t; }
/* rows matching every word, closest first. opts: { country: 'Australia' or 'AU', specialty } */
function rank(list, ws, opts) {
  const o = opts || {}, home = String(o.country || ''), spec = o.specialty || '';
  const local = c => (home && (c.country === home || c.countryCode === home) ? 2 : 0) + (c.countryCode === 'AU' || c.countryCode === 'NZ' ? 1 : 0);
  const out = [], L = list || [];
  /* a word that matches some row as typed gets no typo help ("march" never finds "Marco Island") */
  TYPO.on = false;
  const fuzzy = ws.map(w => w.length >= 5 && !L.some(c => wordScore(indexOf(c), w) > 0));
  for (const c of L) { const s = scoreRow(c, ws, fuzzy); if (s) out.push({ c, s, l: local(c), p: spec && c.specialty === spec ? 1 : 0, n: c.homeSessions || 0 }); }
  /* courses: on an equal match, more upcoming sessions in the doctor's country first (F7) */
  out.sort((a, b) => b.s - a.s || b.n - a.n || b.l - a.l || b.p - a.p || String(a.c.start || '').localeCompare(String(b.c.start || '')));
  return out;
}
/* { rows, words, used, dropped }: `used` is the words the rows match (fewer than `words` when nothing matched them all) */
function search(list, q, opts) {
  const ws = parse(q);
  if (!ws.length) return { rows: (list || []).slice(), words: ws, used: ws, dropped: [], exact: true };
  let used = ws.slice(), r = rank(list, used, opts);
  const dropped = [];
  while (!r.length && used.length > 1) {
    /* drop the word whose removal keeps the strongest matches; on a tie, the later word */
    let top = null;
    for (let i = used.length - 1; i >= 0; i--) {
      const rest = used.filter((_, j) => j !== i), rr = rank(list, rest, opts);
      if (rr.length && (!top || rr[0].s > top.r[0].s)) top = { i, rest, r: rr };
    }
    if (!top) { dropped.push(used.pop()); continue; }
    dropped.push(used[top.i]); used = top.rest; r = top.r;
  }
  return { rows: r.map(x => x.c), scores: r.map(x => x.s), words: ws, used, dropped, exact: !dropped.length };
}
/* courses: the same matcher over name, short name, certifying body, providers, countries and the cities with sessions.
   "course" itself is left out (every row is one). fields(c) -> { name, short, body, providers, countries, places } */
const COURSE_STOP = new Set(['course', 'courses', 'session', 'sessions']);
function courseRow(c, f) {
  const cc = f.codes || [];
  return { id: c.id, name: [f.name, f.short, f.equivalent].filter(Boolean).join(' '), organiser: [f.body, ...(f.providers || [])].filter(Boolean).join(' '), specialty: '', city: '',
    country: (f.countries || []).join(' '), places: (f.places || []).map(p => p + ' ' + (AU_STATES[String(p).split(', ')[1]] || '')).join(' '), countryCode: cc.includes('AU') ? 'AU' : cc.includes('NZ') ? 'NZ' : cc[0] || '', start: '', homeSessions: f.homeSessions || 0 };
}
function searchCourses(courses, q, fieldsOf, opts) {
  const ws = parse(q).filter(w => !COURSE_STOP.has(w)); if (!ws.length) return [];
  const rows = (courses || []).map(c => ({ c, r: courseRow(c, fieldsOf(c)) }));
  const byRow = new Map(rows.map(x => [x.r, x.c])), r = rank(rows.map(x => x.r), ws, opts), out = r.map(x => byRow.get(x.c));
  out.scores = r.map(x => x.s); /* same scale as search(): the app interleaves courses with conferences by score */
  return out;
}
/* Dates typed into a search (improve item 9): "march 2027", "mar 2027", "2027", "feb to apr 2027", "march". Month and year
   words become a window { from: 'YYYY-MM', to: 'YYYY-MM' } (what the When filter takes) and leave the query; the other
   words are returned as `rest`. A month with no year is the next one from today (a year later in the query applies to
   it); a year alone is that whole year. null when the query names no date. */
const MONTH_OF = new Map(MONTHS.map((m, i) => [m, i]).concat(MON3.map((m, i) => [m, i]), [['sept', 8]]));
function dateQuery(q, todayIso) {
  const ws = words(q), ty = +String(todayIso).slice(0, 4), tm = +String(todayIso).slice(5, 7) - 1, months = [], years = [], rest = [], said = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (MONTH_OF.has(w)) { const nx = ws[i + 1] || '', y = /^(19|20)\d\d$/.test(nx) ? +ws[++i] : /^\d\d$/.test(nx) ? 2000 + +ws[++i] : null; months.push({ m: MONTH_OF.get(w), y }); said.push(w + (y ? ' ' + y : '')); } /* "mar 27": a two-digit year after a month (r2b) */
    else if (/^(19|20)\d\d$/.test(w)) { years.push(+w); said.push(w); }
    else rest.push(w);
  }
  if (!months.length && !years.length) return { rest: String(q || ''), window: null, said: '' };
  const ym = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
  let from, to;
  if (months.length) {
    const later = years.length ? years[years.length - 1] : null;
    const L = months.map(x => x.y != null ? ym(x.y, x.m) : later != null ? ym(later, x.m) : ym(x.m < tm ? ty + 1 : ty, x.m)).sort();
    from = L[0]; to = L[L.length - 1];
  } else { years.sort(); from = ym(years[0], 0); to = ym(years[years.length - 1], 11); }
  return { rest: rest.filter(w => !STOP.has(w)).join(' '), window: { from, to }, said: said.join(' ') };
}
const api = { dateQuery, norm, words, parse, auState, AU_STATES, oneEdit, search, searchCourses, wordScore: (c, w) => wordScore(indexOf(c), w) };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HoggySearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
