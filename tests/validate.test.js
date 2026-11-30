'use strict';
/* B30: the evidence rule (tools/evidence.js), the validator (tools/validate-data.js) and the merge step's downgrade
   (tools/merge-shards.js). The validator must pass on the shipped data and fail on each seeded bad row. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const E = require('../tools/evidence');
const { rowProblems } = require('../tools/validate-data');
const ROOT = path.join(__dirname, '..'), DAY = '2026-11-17';
const node = (...a) => spawnSync(process.execPath, a, { cwd: ROOT, encoding: 'utf8' });

const GOOD = { id: 'abc-congress-2027', name: 'ABC Congress 2027', organiser: 'ABC Society', specialty: 'Cardiology', city: 'Porto', country: 'Portugal', countryCode: 'PT', region: 'Europe', lat: 41.15, lng: -8.61, start: '2027-03-12', end: '2027-03-14', format: 'In-person', cpdHours: 0, cpdBody: '', priceFrom: 0, attendees: 0, url: 'https://www.abc.example', blurb: 'Annual congress.', datesConfirmed: true, dateStatus: 'confirmed', sourceUrl: 'https://congress.abc.example/2027', datesSourceUrl: 'https://congress.abc.example/2027', datesQuote: '12–14 March 2027, Porto', verifiedOn: '2026-11-17' };
const errs = r => rowProblems(r, DAY).filter(p => p.level === 'error').map(p => p.msg);

test('evidence rule: all three fields, https, not a site root, organiser domain or allowlist, short quote with the dates', () => {
  assert.equal(E.evidenceProblem(GOOD, { today: DAY }), null);
  const bad = {
    'missing datesQuote': { datesQuote: '' }, 'not https': { datesSourceUrl: 'http://congress.abc.example/2027' },
    'site root': { datesSourceUrl: 'https://congress.abc.example/' }, 'site root (language)': { datesSourceUrl: 'https://www.abc.example/en/' },
    'aggregator': { datesSourceUrl: 'https://10times.com/abc-congress' }, 'organiser': { datesSourceUrl: 'https://abc-congress.example/2027' },
    'longer than 200': { datesQuote: '12–14 March 2027 ' + 'x'.repeat(200) }, 'start day': { datesQuote: '13–14 March 2027' },
    'future': { verifiedOn: '2026-12-01' }, 'ISO': { verifiedOn: '17/11/2026' }
  };
  for (const [k, ch] of Object.entries(bad)) assert.match(String(E.evidenceProblem({ ...GOOD, ...ch }, { today: DAY })), new RegExp(k.replace(/ \(.*\)/, '').split(' ')[0], 'i'), k);
  assert.equal(E.evidenceProblem({ ...GOOD, url: 'https://10times.com/abc', datesSourceUrl: 'https://10times.com/abc/2027' }, { today: DAY }) !== null, true, 'an aggregator url never vouches for itself');
  assert.equal(E.evidenceProblem({ ...GOOD, url: 'https://www.ranzcog.edu.au', datesSourceUrl: 'https://ranzcog.eventsair.com/ranzcog-2027-regional-symposium/key-dates', datesQuote: '12-14 March 2027' }, { today: DAY }), null, 'allowlisted platform host');
  assert.notEqual(E.evidenceProblem({ ...GOOD, url: 'https://lornegenome.org', datesSourceUrl: 'https://web.cvent.com/event/another-event/summary' }, { today: DAY }), null, 'a platform entry is limited to its path');
  assert.equal(E.registrable('asm.asohns.org.au'), 'asohns.org.au'); assert.equal(E.registrable('events.aats.org'), 'aats.org'); assert.equal(E.registrable('site2.convention.co.jp'), 'convention.co.jp');
  assert.ok(E.isSiteRoot('https://x.org') && E.isSiteRoot('https://x.org/index.html') && E.isSiteRoot('https://x.org/pt-br/') && !E.isSiteRoot('https://x.org/asm') && !E.isSiteRoot('https://x.org/?p=12'));
});

test('tools/official-domains.json: every entry has a host, the rows it is for and a note', () => {
  const J = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'official-domains.json'), 'utf8'));
  for (const e of J.official) { assert.match(e.host, /^[a-z0-9.-]+\.[a-z]{2,}$/, JSON.stringify(e)); assert.ok(Array.isArray(e.for) && e.for.length && e.note, e.host); }
  for (const a of J.aggregators) assert.ok(!J.official.some(e => e.host === a || e.host.endsWith('.' + a)), a + ' is both official and an aggregator');
});

test('validator: rows that break a rule are errors', () => {
  assert.deepEqual(errs(GOOD), []);
  const cases = [
    [{ datesQuote: undefined }, /confirmed without valid evidence: missing datesQuote/], [{ datesSourceUrl: 'https://www.abc.example/' }, /site root/],
    [{ legacyConfirmed: true, datesSourceUrl: 'https://www.abc.example/' }, /site root/], [{ datesConfirmed: false, dateStatus: 'estimated', legacyConfirmed: true }, /legacyConfirmed on an estimated row/],
    [{ end: '2027-03-10' }, /end before start/], [{ start: '2027-3-12' }, /start is not an ISO date/], [{ url: 'http://www.abc.example' }, /url is not https/],
    [{ specialty: 'Cardio' }, /not canonical/], [{ countryCode: 'XX' }, /not an ISO 3166 code/], [{ blurb: 'The largest congress.' }, /copy lint/],
    [{ name: '' }, /missing name/], [{ lat: 123 }, /bad lat/]];
  for (const [ch, re] of cases) assert.ok(errs({ ...GOOD, ...ch }).some(m => re.test(m)), `${JSON.stringify(ch)} -> ${errs({ ...GOOD, ...ch }).join('; ')}`);
  assert.deepEqual(errs({ ...GOOD, datesSourceUrl: undefined, datesQuote: undefined, verifiedOn: undefined, legacyConfirmed: true }), [], 'legacy rows are allowed (warning in the summary)');
  assert.deepEqual(errs({ ...GOOD, datesQuote: 'Le congrès le plus important: 12–14 March 2027' }).filter(m => /copy/.test(m)), [], 'the organiser\'s quote is not linted as Hoggy copy');
});

function tmpRoot(rows, shards = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-'));
  fs.mkdirSync(path.join(dir, 'data', 'shards'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data', 'conferences.js'), 'window.HOGGY_CONFERENCES = ' + JSON.stringify(rows, null, 1) + ';\n');
  for (const [f, v] of Object.entries(shards)) fs.writeFileSync(path.join(dir, 'data', 'shards', f), typeof v === 'string' ? v : JSON.stringify(v));
  return dir;
}
const load = dir => { const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(dir, 'data', 'conferences.js'), 'utf8'), ctx); return ctx.window.HOGGY_CONFERENCES; };

test('validator CLI: exits 0 on the shipped data, non-zero on a seeded bad row, duplicates, spellings and bad shards', () => {
  const ok = node('tools/validate-data.js');
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /confirmed \d+: with evidence \d+, legacy \(source not yet re-checked\) \d+/);
  assert.match(ok.stdout, /confirmed rows whose source is a site root: \d+/); assert.match(ok.stdout, /errors: 0/);
  const B = { ...GOOD, id: 'xyz-meeting-2027', name: 'XYZ Meeting 2027', organiser: 'XYZ', start: '2027-05-03', end: '2027-05-04', datesQuote: '3-4 May 2027', datesSourceUrl: 'https://www.abc.example/xyz-2027' };
  const seeded = [
    [[GOOD, { ...B, datesQuote: undefined }], /missing datesQuote/],
    [[GOOD, { ...GOOD }], /duplicate id/],
    [[GOOD, { ...GOOD, id: 'abc-congress-2027-b' }], /same series and start/],
    [[GOOD, { ...B, country: 'Portugal (PT)' }], /countryCode PT has 2 country names/],
    [[GOOD, B], null, { 'bad.json': '[{"id": ' }, /unparseable/],
    [[GOOD, B], null, { 'provenance-dates-2026-11-17.json': [{ id: 'xyz-meeting-2027', verified: true, start: '2027-05-03', end: '2027-05-04', datesSourceUrl: 'https://elsewhere.example/xyz', datesQuote: '3-4 May 2027', verifiedOn: DAY }] }, /evidence breaks the rule: datesSourceUrl host elsewhere\.example/]
  ];
  for (const [rows, re, shards, re2] of seeded) {
    const r = node('tools/validate-data.js', '--root', tmpRoot(rows, shards || {}), '--today', DAY);
    assert.equal(r.status, 1, 'should fail: ' + (re || re2)); assert.match(r.stdout, re || re2);
  }
  const fine = node('tools/validate-data.js', '--root', tmpRoot([GOOD, B]), '--today', DAY); assert.equal(fine.status, 0, fine.stdout);
});

test('merge: confirmed rows without valid evidence become estimates with a reason (data kept); legacy rows stay; migration runs once', () => {
  const legacy = { ...GOOD, id: 'leg-meeting-2027', name: 'LEG Meeting 2027', start: '2027-06-01', end: '2027-06-02', datesSourceUrl: undefined, datesQuote: undefined, verifiedOn: undefined, lastVerified: '2026-11-07' };
  const noEv = { ...legacy, id: 'new-meeting-2027', name: 'NEW Meeting 2027', start: '2027-07-01', end: '2027-07-02' };
  const wrongHost = { ...GOOD, id: 'wh-meeting-2027', name: 'WH Meeting 2027', start: '2027-08-03', end: '2027-08-04', datesSourceUrl: 'https://other.example/wh', datesQuote: '3-4 August 2027' };
  const dir = tmpRoot([GOOD, legacy, noEv, wrongHost].map(r => JSON.parse(JSON.stringify(r))));
  const mig = node('tools/merge-shards.js', '--root', dir, '--today', DAY, '--migrate-legacy'); assert.equal(mig.status, 0, mig.stderr);
  let L = load(dir), by = id => L.find(c => c.id === id);
  assert.equal(by('leg-meeting-2027').legacyConfirmed, true); assert.equal(by('new-meeting-2027').legacyConfirmed, true, 'migration marks every evidence-less confirmed row');
  assert.equal(by('wh-meeting-2027').datesConfirmed, false, 'partial or wrong evidence is never legacy');
  assert.match(by('wh-meeting-2027').estimateReason, /not the organiser's domain/); assert.equal(by('wh-meeting-2027').datesQuote, '3-4 August 2027', 'evidence kept for review');
  assert.equal(by('abc-congress-2027').datesConfirmed, true); assert.equal(by('abc-congress-2027').legacyConfirmed, undefined);
  assert.equal(node('tools/merge-shards.js', '--root', dir, '--migrate-legacy').status, 1, 'the migration refuses to run twice');
  /* after the migration a new evidence-less confirmed row (e.g. from a desk shard) is an estimate */
  fs.writeFileSync(path.join(dir, 'data', 'shards', 'desk-pt-2026-11-17.json'), JSON.stringify([{ ...noEv, id: 'desk-meeting-2027', name: 'DESK Meeting 2027', start: '2027-09-01', end: '2027-09-02', legacyConfirmed: true }]));
  assert.equal(node('tools/merge-shards.js', '--root', dir, '--today', DAY).status, 0);
  L = load(dir);
  assert.equal(by('desk-meeting-2027').datesConfirmed, false); assert.match(by('desk-meeting-2027').estimateReason, /missing datesSourceUrl, datesQuote, verifiedOn/);
  assert.equal(by('leg-meeting-2027').legacyConfirmed, true); assert.equal(by('leg-meeting-2027').lastVerified, '2026-11-07', 'a merge never re-stamps lastVerified');
  const before = fs.readFileSync(path.join(dir, 'data', 'conferences.js'), 'utf8');
  node('tools/merge-shards.js', '--root', dir, '--today', '2026-12-24');
  assert.equal(fs.readFileSync(path.join(dir, 'data', 'conferences.js'), 'utf8'), before, 'merging again (another day) changes nothing');
  assert.equal(node('tools/validate-data.js', '--root', dir, '--today', DAY).status, 0);
});

/* destination CPD fields (tools/destination-fields.js): optional, additive, validated when present */
const D = require('../tools/destination-fields');
const DEST = { tags: ['ski', 'destination'], schedule: { pattern: 'Sessions 7:15–10:30 and 15:15–18:30', quote: '07:15 am - 08:15 am … 17:30 pm - 18:30 pm', sourceUrl: 'https://congress.abc.example/2027/program.pdf' }, organiserType: 'hospital', accreditation: { text: 'RACGP CPD approved 12 hours', sourceUrl: 'https://congress.abc.example/2027' }, audience: 'Anaesthetists and general practitioners' };

test('destination fields: a row without them is unchanged; valid ones pass; each broken one is an error', () => {
  assert.deepEqual(D.destinationProblems(GOOD), []); assert.equal(D.hasDestinationFields(GOOD), false); assert.deepEqual(D.pickDestination(GOOD), {});
  assert.deepEqual(errs({ ...GOOD, ...DEST }), []);
  const cases = [
    [{ tags: ['ski', 'apres'] }, /tag "apres" is not in the vocabulary/], [{ tags: [] }, /non-empty array/], [{ tags: 'ski' }, /non-empty array/], [{ tags: ['ski', 'ski'] }, /repeated/],
    [{ schedule: { pattern: 'Mornings only', sourceUrl: DEST.schedule.sourceUrl } }, /schedule\.quote is missing/],
    [{ schedule: { ...DEST.schedule, sourceUrl: 'http://congress.abc.example/p.pdf' } }, /schedule\.sourceUrl is missing or not https/],
    [{ schedule: { ...DEST.schedule, sourceUrl: undefined } }, /schedule\.sourceUrl/], [{ schedule: { ...DEST.schedule, pattern: '' } }, /schedule\.pattern/],
    [{ schedule: { ...DEST.schedule, quote: 'A wonderful week away' } }, /says nothing about session times/], [{ schedule: 'Mornings' }, /schedule must be an object/],
    [{ schedule: { ...DEST.schedule, pattern: 'The best mornings: 7:00–10:00' } }, /copy lint: "best" in schedule\.pattern/],
    [{ organiserType: 'charity' }, /organiserType "charity"/],
    [{ accreditation: { text: 'RACGP CPD approved 12 hours' } }, /accreditation\.sourceUrl/], [{ accreditation: { sourceUrl: DEST.accreditation.sourceUrl } }, /accreditation\.text is missing/],
    [{ accreditation: { text: 'x'.repeat(301), sourceUrl: DEST.accreditation.sourceUrl } }, /accreditation\.text/], [{ audience: 'y'.repeat(201) }, /audience/]];
  for (const [ch, re] of cases) assert.ok(errs({ ...GOOD, ...DEST, ...ch }).some(m => re.test(m)), `${JSON.stringify(ch)} -> ${errs({ ...GOOD, ...DEST, ...ch }).join('; ')}`);
  assert.deepEqual(errs({ ...GOOD, ...DEST, schedule: { ...DEST.schedule, quote: 'Mornings of world-class CME. Afternoons in paradise.' } }), [], 'the organiser\'s quote is not linted, and words like "mornings" count as session times');
  assert.deepEqual(D.pickDestination({ ...DEST, tags: ['destination', 'ski'] }).tags, ['ski', 'destination'], 'tags come out in vocabulary order');
  const dropped = []; assert.deepEqual(D.pickDestination({ id: 'x', tags: ['ski'], organiserType: 'charity' }, dropped), { tags: ['ski'] }); assert.equal(dropped.length, 1);
});

test('merge and validator CLI: destination fields are carried from shards and provenance entries, invalid ones are left out', () => {
  const NEW = { ...GOOD, id: 'ski-meeting-2027', name: 'SKI Meeting 2027', organiser: 'SKI Society', start: '2027-01-10', end: '2027-01-15', datesQuote: '10 to 15 January 2027', datesSourceUrl: 'https://www.abc.example/ski-2027', ...DEST };
  const BAD = { ...GOOD, id: 'sun-meeting-2027', name: 'SUN Meeting 2027', organiser: 'SUN Society', start: '2027-06-22', end: '2027-06-24', datesQuote: '22-24 June 2027', datesSourceUrl: 'https://www.abc.example/sun-2027', tags: ['beach', 'yacht'], organiserType: 'society', schedule: { pattern: 'Mornings', quote: 'Sessions end by 12:15 PM' } };
  const dir = tmpRoot([JSON.parse(JSON.stringify(GOOD))], { 'destinations-2026-11.json': [NEW, BAD], 'provenance-destinations-2026-11.json': [{ id: GOOD.id, tags: ['destination'], organiserType: 'society', note: 'tags only' }] });
  const before = load(dir)[0];
  const m = node('tools/merge-shards.js', '--root', dir, '--today', DAY); assert.equal(m.status, 0, m.stdout + m.stderr);
  assert.match(m.stdout, /destination fields \{"newRows":2,"fromProvenance":1,"dropped":2\}/); assert.match(m.stdout, /sun-meeting-2027: tag "yacht"/);
  const L = load(dir), by = id => L.find(c => c.id === id);
  assert.deepEqual(JSON.parse(JSON.stringify(by('ski-meeting-2027').schedule)), DEST.schedule); assert.deepEqual([...by('ski-meeting-2027').tags], ['ski', 'destination']);
  assert.equal(by('ski-meeting-2027').organiserType, 'hospital'); assert.equal(by('ski-meeting-2027').accreditation.text, 'RACGP CPD approved 12 hours'); assert.equal(by('ski-meeting-2027').datesConfirmed, true);
  assert.equal(by('sun-meeting-2027').tags, undefined, 'a tag outside the vocabulary drops the field, not the row'); assert.equal(by('sun-meeting-2027').schedule, undefined);
  assert.equal(by('sun-meeting-2027').organiserType, 'society'); assert.equal(by('sun-meeting-2027').datesConfirmed, true);
  const g = by(GOOD.id); assert.deepEqual([...g.tags], ['destination'], 'a tags-only provenance entry tags an existing row');
  for (const k of ['start', 'end', 'datesConfirmed', 'datesQuote', 'datesSourceUrl', 'verifiedOn', 'blurb']) assert.equal(g[k], before[k], k + ' untouched by a tags-only entry');
  const ok = node('tools/validate-data.js', '--root', dir, '--today', DAY); assert.equal(ok.status, 0, ok.stdout); assert.match(ok.stdout, /destination fields: 2 rows tagged, 1 with a stated session pattern/);
  const again = fs.readFileSync(path.join(dir, 'data', 'conferences.js'), 'utf8'); node('tools/merge-shards.js', '--root', dir, '--today', DAY);
  assert.equal(fs.readFileSync(path.join(dir, 'data', 'conferences.js'), 'utf8'), again, 'merging again changes nothing');
  /* what the app serves and what a provenance shard carries must be valid: both are errors */
  fs.writeFileSync(path.join(dir, 'data', 'shards', 'provenance-destinations-2026-12.json'), JSON.stringify([{ id: GOOD.id, tags: ['yacht'], note: 'bad tag' }]));
  const r1 = node('tools/validate-data.js', '--root', dir, '--today', DAY); assert.equal(r1.status, 1); assert.match(r1.stdout, /provenance-destinations-2026-12\.json abc-congress-2027: tag "yacht"/);
  const r2 = node('tools/validate-data.js', '--root', tmpRoot([{ ...GOOD, accreditation: { text: 'RACGP CPD approved 12 hours' } }]), '--today', DAY); assert.equal(r2.status, 1); assert.match(r2.stdout, /accreditation\.sourceUrl is missing or not https/);
});

/* wave 6 (25 Nov 2026): the merge window runs to 2029-12-31 (WCLC 2029 Melbourne); a row starting in 2030 is still refused */
test('merge: rows may start up to 2029-12-31; later starts are rejected as out of range', () => {
  const r2029 = { ...GOOD, id: 'abc-congress-2029', name: 'ABC Congress 2029', start: '2029-12-31', end: '2030-01-02', datesQuote: '31 December 2029 – 2 January 2030', datesSourceUrl: 'https://www.abc.example/2029' };
  const r2030 = { ...GOOD, id: 'abc-congress-2030', name: 'ABC Congress 2030', start: '2030-01-05', end: '2030-01-07', datesQuote: '5-7 January 2030', datesSourceUrl: 'https://www.abc.example/2030' };
  const dir = tmpRoot([JSON.parse(JSON.stringify(GOOD))], { 'wave6-test.json': [r2029, r2030] });
  const m = node('tools/merge-shards.js', '--root', dir, '--today', DAY); assert.equal(m.status, 0, m.stdout + m.stderr);
  const ids = load(dir).map(c => c.id);
  assert.ok(ids.includes('abc-congress-2029'), 'a 2029 start merges'); assert.ok(!ids.includes('abc-congress-2030'), 'a 2030 start does not');
  assert.match(m.stdout, /wave6-test\.json: abc-congress-2030: out of range/);
});

test('merge: on event platforms (CloudCME, EthosCE) an event-id query string keeps two same-day events on one host apart', () => {
  const cc = (eid, extra = {}) => ({ ...GOOD, id: 'ccme-event-' + eid, name: 'CCME Event ' + eid, organiser: 'UCSF', start: '2027-02-14', end: '2027-02-16', url: 'https://ucsf.cloud-cme.com/default.aspx?P=0&EID=' + eid, sourceUrl: 'https://ucsf.cloud-cme.com/default.aspx?P=0&EID=' + eid, datesSourceUrl: 'https://ucsf.cloud-cme.com/default.aspx?P=0&EID=' + eid, datesQuote: 'Sunday, February 14, 2027', ...extra });
  const other = (n, u) => ({ ...GOOD, id: 'other-event-' + n, name: 'Other Event ' + n, organiser: 'Other', start: '2027-04-04', end: '2027-04-05', url: u, sourceUrl: u, datesSourceUrl: u, datesQuote: '4-5 April 2027' });
  const shard = [cc(101), cc(102), cc(101, { id: 'ccme-event-101-again', name: 'CCME Event 101 Again', url: 'https://ucsf.cloud-cme.com/default.aspx?EID=101&P=5' }),
    other('a', 'https://www.abc.example/events/default.aspx?id=1'), other('b', 'https://www.abc.example/events/default.aspx?id=2')];
  const dir = tmpRoot([JSON.parse(JSON.stringify(GOOD))], { 'global5-test.json': shard });
  const m = node('tools/merge-shards.js', '--root', dir, '--today', DAY); assert.equal(m.status, 0, m.stdout + m.stderr);
  const ids = load(dir).map(c => c.id);
  assert.ok(ids.includes('ccme-event-101') && ids.includes('ccme-event-102'), 'two CloudCME events, same host and day, different EID: both kept');
  assert.ok(!ids.includes('ccme-event-101-again'), 'the same EID (other parameters differ) is still a duplicate');
  assert.ok(ids.includes('other-event-a') && !ids.includes('other-event-b'), 'on other hosts the query string is still ignored');
});

/* dedupe-2026-12: a course date's home is data/courses/sessions.json; conference rows that repeat one are removed with a fix entry
   (remove + duplicateOfSession), single course runs without a session are tagged listing "course" (not kind: app.js reads that as a course-session event), and the merge guards new rows */
const CD = require('../tools/course-dupes');
const COURSES = {
  courses: [{ id: 'atls', name: 'Advanced Trauma Life Support (ATLS), UK (RCS England / RCSEd)' }, { id: 'rcpsg-gi-anastomosis', name: 'GI Anastomosis Techniques Course (RCPSG)' }, { id: 'auc-paediatric-trauma', name: 'Paediatric trauma modules with osteosynthesis workshop (AUC / DGU)' }],
  sessions: [
    { id: 'atls-full-glasgow-2027-03-02', courseId: 'atls', variant: 'full', courseTitle: 'Advanced Trauma Life Support (ATLS) Provider course 11E', city: 'Glasgow', country: 'GB', start: '2027-03-02', end: '2027-03-03' },
    { id: 'atls-instructor-london-2027-03-02', courseId: 'atls', variant: 'instructor', courseTitle: 'Advanced Trauma Life Support (ATLS) Instructor course 11E', city: 'London', country: 'GB', start: '2027-03-02', end: '2027-03-03' },
    { id: 'gi-anastomosis-glasgow-2027-03-04', courseId: 'rcpsg-gi-anastomosis', variant: 'full', city: 'Glasgow', country: 'GB', start: '2027-03-04', end: '2027-03-04' },
    { id: 'auc-kids-d-muenchen-2027-07-04', courseId: 'auc-paediatric-trauma', variant: 'modul-d', city: 'München', country: 'DE', start: '2027-07-04', end: '2027-07-05' }
  ]
};
const CROW = (id, name, city, start, extra = {}) => ({ ...GOOD, id, name, organiser: 'Royal College of Surgeons of England', city, country: 'United Kingdom', countryCode: 'GB', start, end: start, url: 'https://www.rcseng.ac.uk/courses/' + id, sourceUrl: 'https://www.rcseng.ac.uk/courses/' + id, datesSourceUrl: 'https://www.rcseng.ac.uk/courses/' + id, datesQuote: start, ...extra });

test('course dupes: same course, city and start match a session; another course, variant, city or day does not', () => {
  const idx = CD.buildIndex(COURSES), m = r => (CD.sessionMatch(r, idx) || {}).session;
  assert.equal(m(CROW('a', 'RCS England Advanced Trauma Life Support (ATLS) Provider Course (Glasgow, 2 Mar 2027)', 'Glasgow', '2027-03-02')).id, 'atls-full-glasgow-2027-03-02');
  assert.equal(m(CROW('b', 'RCS England Advanced Trauma Life Support (ATLS) Provider Course (London, 2 Mar 2027)', 'London', '2027-03-02')), undefined, 'provider course vs an instructor session the same day');
  assert.equal(m(CROW('c', 'RCS England Advanced Trauma Life Support (ATLS) Provider Course (Leeds, 2 Mar 2027)', 'Leeds', '2027-03-02')), undefined, 'other city');
  assert.equal(m(CROW('d', 'RCS England Advanced Trauma Life Support (ATLS) Provider Course (Glasgow, 3 Mar 2027)', 'Glasgow', '2027-03-03')), undefined, 'other start');
  assert.equal(m(CROW('e', 'Vascular Anastomosis Techniques Course (Glasgow, Mar 2027)', 'Glasgow', '2027-03-04')), undefined, 'GI and vascular anastomosis are two courses');
  assert.equal(m(CROW('f', 'Prostate Cancer Training and Update Day (Glasgow, Mar 2027)', 'Glasgow', '2027-03-04')), undefined, 'another course on the same day');
  assert.equal(m({ ...CROW('g', 'AUC Kindertraumatologie Modul D (München, Jul 2027)', 'Munich', '2027-07-04'), country: 'Germany', countryCode: 'DE' }).id, 'auc-kids-d-muenchen-2027-07-04', 'Munich = München');
  assert.equal(CD.looksLikeCourse({ name: 'RCS England Basic Surgical Skills (BSS) Course (Leeds, 4 Mar 2027)' }), true);
  assert.equal(CD.looksLikeCourse({ name: 'CAEP AIME Airway Course (Calgary, Feb 2027)' }), true);
  for (const n of ['PCDS Annual Conference 2027', 'Cardiology for Primary Care (Maui, Feb 2027)', 'Course Directors Annual Meeting (London, Feb 2027)', 'ATLS Provider Course 2027'])
    assert.equal(CD.looksLikeCourse({ name: n }), false, n);
});

function courseRoot(rows, shards = {}) {
  const dir = tmpRoot(rows, shards); fs.mkdirSync(path.join(dir, 'data', 'courses'));
  fs.writeFileSync(path.join(dir, 'data', 'courses', 'catalogue.json'), JSON.stringify({ courses: COURSES.courses }));
  fs.writeFileSync(path.join(dir, 'data', 'courses', 'sessions.json'), JSON.stringify({ sessions: COURSES.sessions }));
  return dir;
}
test('merge guard: a new row that repeats a course session warns, fails with --fail-on-course-dupes; a fix entry removes it for good', () => {
  const dup = CROW('rcs-atls-glasgow-2027-03-02', 'RCS England Advanced Trauma Life Support (ATLS) Provider Course (Glasgow, 2 Mar 2027)', 'Glasgow', '2027-03-02');
  const run = CROW('rcs-bss-leeds-2027-03-09', 'RCS England Basic Surgical Skills (BSS) Course (Leeds, 9 Mar 2027)', 'Leeds', '2027-03-09');
  const dir = courseRoot([JSON.parse(JSON.stringify(GOOD))], { 'global-test.json': [dup, run] }), file = path.join(dir, 'data', 'conferences.js');
  const before = fs.readFileSync(file, 'utf8');
  const strict = node('tools/merge-shards.js', '--root', dir, '--today', DAY, '--fail-on-course-dupes');
  assert.equal(strict.status, 1, strict.stdout); assert.match(strict.stdout, /FAIL: 1 new row\(s\) match a course session[\s\S]*rcs-atls-glasgow-2027-03-02 = course session atls-full-glasgow-2027-03-02/);
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'nothing written');
  const warn = node('tools/merge-shards.js', '--root', dir, '--today', DAY); assert.equal(warn.status, 0, warn.stderr); assert.match(warn.stdout, /WARN: 1 new row\(s\) match a course session/);
  let v = node('tools/validate-data.js', '--root', dir, '--today', DAY, '--json'); assert.equal(v.status, 0, v.stdout);
  let r = JSON.parse(v.stdout); assert.equal(r.summary.courseSessionDupes, 1); assert.ok(r.warnings.some(w => /rcs-atls-glasgow-2027-03-02: same course date as course session atls-full-glasgow-2027-03-02/.test(w)));
  assert.ok(r.warnings.some(w => /rcs-bss-leeds-2027-03-09: looks like one dated course run/.test(w)));
  fs.writeFileSync(path.join(dir, 'data', 'shards', 'fix-dedupe-test.json'), JSON.stringify([
    { id: dup.id, remove: true, duplicateOfSession: 'atls-full-glasgow-2027-03-02', note: 'same course date as the session' },
    { id: run.id, set: { listing: 'course' }, note: 'one dated course run' }]));
  v = node('tools/validate-data.js', '--root', dir, '--today', DAY); assert.equal(v.status, 1); assert.match(v.stdout, /marked remove but is still in conferences\.js[\s\S]*listing fix not applied|listing fix not applied[\s\S]*marked remove/);
  const m = node('tools/merge-shards.js', '--root', dir, '--today', DAY, '--fail-on-course-dupes'); assert.equal(m.status, 0, m.stdout + m.stderr);
  const L = load(dir); assert.ok(!L.some(c => c.id === dup.id), 'removed, and a rebuild from the shard does not bring it back');
  assert.equal(L.find(c => c.id === run.id).listing, 'course'); assert.ok(!L.some(c => 'kind' in c), 'no conference row carries kind');
  assert.equal(L.find(c => c.id === GOOD.id).listing, undefined, 'no listing means conference; other rows untouched');
  r = JSON.parse(node('tools/validate-data.js', '--root', dir, '--today', DAY, '--json').stdout);
  assert.equal(r.errors.length, 0, r.errors.join('\n')); assert.equal(r.summary.courseSessionDupes, 0); assert.equal(r.summary.upcomingKindCourse, 1); assert.equal(r.summary.upcomingCourseSessions, 4);
  fs.writeFileSync(path.join(dir, 'data', 'shards', 'fix-dedupe-test.json'), JSON.stringify([{ id: run.id, set: { listing: 'workshop' }, note: 'bad listing' }]));
  assert.equal(node('tools/merge-shards.js', '--root', dir, '--today', DAY).status, 1, 'unknown listing refused');
  assert.ok(errs({ ...GOOD, listing: 'workshop' }).some(e => /listing must be/.test(e))); assert.deepEqual(errs({ ...GOOD, listing: 'course' }), []);
  assert.ok(errs({ ...GOOD, kind: 'course' }).some(e => /kind is reserved/.test(e)), 'kind on a conference row is an error');
});
