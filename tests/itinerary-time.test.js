'use strict';
/* Gate 5.3, time zones (docs/pm/itinerary-spec.md): every row, on lib/itinerary.js. tests/itinerary.test.js runs this file
   again with the process zone set to UTC, America/Los_Angeles, Australia/Brisbane and Pacific/Auckland and checks the
   results are identical. Run: node --test tests/itinerary-time.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const I = require('../lib/itinerary.js');
const NOW = Date.parse('2026-12-01T00:00:00Z'), M = '−';
const typed = input => I.validate(input, { now: NOW, typed: true });
const flight = (from, to, s, e, extra) => typed({ kind: 'flight', details: { flight: 'QF100' }, from: { code: from }, to: { code: to }, startLocal: s, endLocal: e, ...extra });
const mins = it => (it.endUtc - it.startUtc) / 60e3;
const labels = it => [I.zoneLabel(it.startTz, it.startUtc), I.zoneLabel(it.endTz, it.endUtc)];
const notes = days => days.flatMap(d => d.rows).filter(r => r.type === 'zone').map(r => r.text);
const withId = (v, id) => ({ ...v.item, id, status: 'active' });
/* every result this file checks, collected so the four process zones can be compared */
const DIGEST = [];
const rec = (k, v) => { DIGEST.push([k, v]); return v; };
test.after(() => { if (process.env.HOGGY_TZ_DIGEST) fs.writeFileSync(process.env.HOGGY_TZ_DIGEST, JSON.stringify(DIGEST)); });

test('BNE 10:00 -> SYD 12:35, 15 Jan 2027: AEST -> AEDT, 1 h 35 min', () => {
  const v = flight('BNE', 'SYD', '2027-01-15T10:00', '2027-01-15T12:35');
  assert.deepEqual([v.errors, v.problems, v.review], [{}, {}, false]);
  assert.deepEqual(rec('bne-syd', [...labels(v.item), I.duration(mins(v.item)), v.item.startUtc, v.item.endUtc]), ['AEST', 'AEDT', '1 h 35 min', Date.parse('2027-01-15T00:00:00Z'), Date.parse('2027-01-15T01:35:00Z')]);
});

test('SYD 10:00 -> BNE 10:30, 15 Jan 2027: AEDT -> AEST, 1 h 30 min, note "Brisbane −1 h"', () => {
  const v = flight('SYD', 'BNE', '2027-01-15T10:00', '2027-01-15T10:30');
  assert.deepEqual(rec('syd-bne-jan', [...labels(v.item), I.duration(mins(v.item))]), ['AEDT', 'AEST', '1 h 30 min']);
  assert.deepEqual(rec('syd-bne-jan-note', notes(I.timeline([withId(v, 'a')]))), [`Brisbane ${M}1 h`]);
});

test('SYD -> BNE, 15 Jul 2027: both +10, no zone note', () => {
  const v = flight('SYD', 'BNE', '2027-07-15T10:00', '2027-07-15T11:30');
  assert.deepEqual(rec('syd-bne-jul', [I.offsetMin(v.item.startTz, v.item.startUtc), I.offsetMin(v.item.endTz, v.item.endUtc), ...labels(v.item)]), [600, 600, 'AEST', 'AEST']);
  assert.deepEqual(notes(I.timeline([withId(v, 'a')])), []);
});

test('Tweed Heads NSW conference, flight into Gold Coast (OOL), January: airport on Brisbane time, venue on Sydney time, note "Tweed Heads +1 h"', () => {
  const v = flight('MEL', 'OOL', '2027-01-20T08:00', '2027-01-20T09:30');
  assert.equal(v.item.endTz, 'Australia/Brisbane');
  assert.equal(I.zoneOf({ city: 'Tweed Heads', country: 'AU' }).tz, 'Australia/Sydney');
  assert.equal(I.zoneOf({ name: 'Tweed Heads Civic Centre', addr: '1 Tweed Coast Way, Tweed Heads NSW 2485' }).tz, 'Australia/Sydney');
  assert.equal(I.zoneOf({ lat: -28.18, lng: 153.54, country: 'AU' }), null, 'coordinates alone on the border: two airports disagree, so unknown');
  const days = I.timeline([withId(v, 'f')], { conf: { id: 'c', name: 'Rural Update', start: '2027-01-21', end: '2027-01-22', city: 'Tweed Heads', country: 'AU', venue: 'Tweed Heads Civic Centre' } });
  assert.deepEqual(rec('tweed', notes(days)), [`Gold Coast ${M}1 h`, 'Tweed Heads +1 h']);
});

test('SYD -> AKL: Auckland +2 h in January and July; +3 h on 28 Sep 2027 (NZ on daylight time, NSW not yet)', () => {
  for (const [s, e, want] of [['2027-01-15T09:00', '2027-01-15T14:00', '+2 h'], ['2027-07-15T09:00', '2027-07-15T14:00', '+2 h'], ['2027-09-28T09:00', '2027-09-28T15:00', '+3 h']]) {
    const v = flight('SYD', 'AKL', s, e);
    assert.deepEqual(v.problems, {}); assert.deepEqual(rec('syd-akl-' + s, notes(I.timeline([withId(v, 'a')]))), ['Auckland ' + want], s);
  }
});

test('AKL 19:30 -> LAX 12:30 the same calendar day: accepted, about 12 h', () => {
  const v = flight('AKL', 'LAX', '2027-07-15T19:30', '2027-07-15T12:30');
  assert.deepEqual([v.errors, v.problems], [{}, {}]); assert.ok(v.item.endLocal < v.item.startLocal, 'arrival clock earlier than departure');
  assert.equal(rec('akl-lax', mins(v.item)), 12 * 60);
  const row = I.timeline([withId(v, 'a')])[0].rows[0]; assert.equal(row.plus, 0);
});

test('LAX 22:30 -> SYD 08:15 two days later: accepted, +2', () => {
  const v = flight('LAX', 'SYD', '2027-01-15T22:30', '2027-01-17T08:15');
  assert.deepEqual([v.errors, v.problems], [{}, {}]);
  const days = I.timeline([withId(v, 'a')]);
  assert.equal(days.length, 1, 'an overnight flight sits under its departure day'); assert.equal(days[0].date, '2027-01-15');
  assert.deepEqual(rec('lax-syd', [days[0].rows[0].plus, I.duration(mins(v.item))]), [2, '14 h 45 min']);
});

test('PER, ADL, DRW, HBA in January and July: +8; +10:30 / +9:30; +9:30 both; +11 / +10', () => {
  const off = (code, day) => { const v = flight(code, 'SYD', day + 'T09:00', day + 'T15:00'); return I.offsetMin(v.item.startTz, v.item.startUtc); };
  const got = ['PER', 'ADL', 'DRW', 'HBA'].map(c => [off(c, '2027-01-15'), off(c, '2027-07-15')]);
  assert.deepEqual(rec('capitals', got), [[480, 480], [630, 570], [570, 570], [660, 600]]);
  assert.deepEqual(['PER', 'ADL', 'DRW', 'HBA'].map(c => { const v = flight(c, 'SYD', '2027-01-15T09:00', '2027-01-15T15:00'); return I.zoneLabel(v.item.startTz, v.item.startUtc); }), ['AWST', 'ACDT', 'ACST', 'AEDT']);
});

test('SYD 02:30 on 3 Oct 2027 does not exist; on 4 Apr 2027 it happens twice: both wait in review, never resolved', () => {
  for (const day of ['2027-10-03', '2027-04-04']) {
    const v = flight('SYD', 'BNE', day + 'T02:30', day + 'T05:00');
    assert.equal(v.review, true, day); assert.equal(v.problems.startLocal, 'That time falls in a clock change. Check it'); assert.equal(v.item.startUtc, null);
    assert.deepEqual(I.validate(v.item, { now: NOW }).problems.startLocal, 'That time falls in a clock change. Check it', 'imports too');
  }
  assert.equal(rec('gap', I.toInstant('2027-10-03T02:30', 'Australia/Sydney').status), 'gap');
  const fold = I.toInstant('2027-04-04T02:30', 'Australia/Sydney');
  assert.deepEqual(rec('fold', [fold.status, fold.candidates]), ['fold', [Date.parse('2027-04-03T15:30:00Z'), Date.parse('2027-04-03T16:30:00Z')]]);
  assert.equal(I.toInstant('2027-10-03T03:00', 'Australia/Sydney').status, 'ok'); assert.equal(I.toInstant('2027-04-04T03:00', 'Australia/Sydney').status, 'ok');
});

test('Stay 14-17 Mar: 3 nights, still 14 and 17 Mar for a viewer in any zone', () => {
  const v = typed({ kind: 'stay', title: 'Harbour View Hotel', to: { name: 'Harbour View Hotel', addr: '7 Example St, Sydney NSW 2000' }, startLocal: '2027-03-14', endLocal: '2027-03-17', providerRef: '1234567' });
  assert.deepEqual([v.errors, v.problems], [{}, {}]);
  assert.deepEqual(rec('stay', [I.nights(v.item), v.item.startLocal, v.item.endLocal, v.item.startUtc, v.item.endUtc, v.item.startTz]), [3, '2027-03-14', '2027-03-17', null, null, 'Australia/Sydney']);
  const days = I.timeline([withId(v, 's')]);
  assert.deepEqual(rec('stay-rows', days.map(d => [d.date, d.rows.map(r => r.role).join()])), [['2027-03-14', 'checkin'], ['2027-03-15', 'staying'], ['2027-03-16', 'staying'], ['2027-03-17', 'checkout']]);
  assert.equal(typed({ kind: 'stay', title: 'X', startLocal: '2027-03-17', endLocal: '2027-03-14' }).errors.endLocal, 'Check-out is before check-in');
});

test('Unknown airport code: review, shown as local time, no conversion', () => {
  const v = flight('SYD', 'ZZZ', '2027-03-04T07:05', '2027-03-04T09:00');
  assert.equal(v.review, true); assert.equal(v.problems.to, 'Unknown airport');
  assert.deepEqual(rec('unknown', [v.item.endTz, v.item.endUtc, I.zoneLabel(v.item.endTz, 0), v.item.endLocal]), [null, null, 'local time', '2027-03-04T09:00']);
});

test('.ics: the BNE -> SYD flight as UTC instants; stay and conference as VALUE=DATE with exclusive end', () => {
  const f = withId(flight('BNE', 'SYD', '2027-01-15T10:00', '2027-01-15T12:35'), 'f1');
  const s = withId(typed({ kind: 'stay', title: 'Harbour View Hotel', startLocal: '2027-01-15', endLocal: '2027-01-18' }), 's1');
  const out = I.ics([f, s], { now: NOW, conf: { id: 'c1', name: 'Cardiology Update', start: '2027-01-16', end: '2027-01-18', city: 'Sydney' } });
  const ev = out.split('BEGIN:VEVENT').slice(1);
  assert.match(ev[0], /\r\nDTSTART:20270115T000000Z\r\nDTEND:20270115T013500Z\r\n/);
  assert.match(ev[1], /\r\nDTSTART;VALUE=DATE:20270115\r\nDTEND;VALUE=DATE:20270119\r\n/);
  assert.match(ev[2], /\r\nDTSTART;VALUE=DATE:20270116\r\nDTEND;VALUE=DATE:20270119\r\n/);
  assert.match(out, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/); assert.match(out, /END:VCALENDAR\r\n$/);
  assert.ok(out.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'lines folded at 75 octets');
  rec('ics', out);
});

test('every AU and NZ conference city in data/conferences.js resolves to a zone; the named ones are right', () => {
  const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'data', 'conferences.js'), 'utf8'), ctx);
  const rows = ctx.window.HOGGY_CONFERENCES.filter(c => c.countryCode === 'AU' || c.countryCode === 'NZ'), unknown = [], by = {};
  for (const c of rows) { const z = I.zoneOf({ city: c.city, country: c.countryCode, lat: c.lat, lng: c.lng }); if (!z) unknown.push(`${c.id} ${c.city}`); else by[c.city] = z.tz; }
  assert.deepEqual(unknown, []);
  /* the explicit table, not the nearest airport, answers for every AU/NZ conference city */
  for (const c of rows) assert.equal(I.zoneOf({ city: c.city, country: c.countryCode }) && I.zoneOf({ city: c.city, country: c.countryCode }).how, 'place', c.city);
  const want = { Brisbane: 'Australia/Brisbane', 'Gold Coast': 'Australia/Brisbane', Cairns: 'Australia/Brisbane', Adelaide: 'Australia/Adelaide', Darwin: 'Australia/Darwin', Perth: 'Australia/Perth', Hobart: 'Australia/Hobart',
    'Broken Hill': 'Australia/Broken_Hill', Auckland: 'Pacific/Auckland', Queenstown: 'Pacific/Auckland', Kingscliff: 'Australia/Sydney', Sydney: 'Australia/Sydney', Melbourne: 'Australia/Melbourne', Canberra: 'Australia/Sydney' };
  for (const [city, tz] of Object.entries(want)) assert.equal(I.zoneOf({ city, country: /Auckland|Queenstown/.test(city) ? 'NZ' : 'AU' }).tz, tz, city);
  assert.equal(I.zoneOf({ city: 'Tāmaki Makaurau Auckland', country: 'NZ' }).tz, 'Pacific/Auckland');
  assert.equal(I.zoneOf({ city: 'Queensland (city not stated)', country: 'AU' }).tz, 'Australia/Brisbane');
  assert.equal(I.zoneOf({ city: 'Chatham Islands', country: 'NZ' }).tz, 'Pacific/Chatham');
  rec('cities', Object.keys(by).sort().map(k => k + '=' + by[k]));
});

test('timeline order: SYD -> AKL -> SYD with a stay and three conference days', () => {
  const out = withId(flight('SYD', 'AKL', '2027-03-09T09:00', '2027-03-09T14:00', { details: { flight: 'QF145' } }), 'out');
  const back = withId(flight('AKL', 'SYD', '2027-03-13T15:00', '2027-03-13T16:40', { details: { flight: 'QF146' } }), 'back');
  const stay = withId(typed({ kind: 'stay', title: 'Harbourside Hotel', to: { name: 'Harbourside Hotel', addr: '1 Quay St, Auckland 1010' }, startLocal: '2027-03-09', endLocal: '2027-03-13' }), 'stay');
  const conf = { id: 'nzconf', name: 'NZ Medical Congress', start: '2027-03-10', end: '2027-03-12', city: 'Auckland', country: 'NZ', venue: 'Aotea Centre' };
  const days = I.timeline([back, stay, out], { conf });
  const got = days.map(d => [d.date, d.conf ? `Day ${d.conf.n} of ${d.conf.of}` : '', d.rows.map(r => r.type === 'zone' ? 'zone ' + r.text : r.type === 'connector' ? `connector ${r.fromLabel} -> ${r.toLabel}` : `${r.role} ${r.id}`)]);
  assert.deepEqual(rec('order', got), [
    ['2027-03-09', '', ['leg out', 'zone Auckland +2 h', 'connector Auckland -> Harbourside Hotel', 'checkin stay']],
    ['2027-03-10', 'Day 1 of 3', ['connector Harbourside Hotel -> Aotea Centre', 'confday conf:nzconf', 'staying stay']],
    ['2027-03-11', 'Day 2 of 3', ['confday conf:nzconf', 'staying stay']],
    ['2027-03-12', 'Day 3 of 3', ['confday conf:nzconf', 'staying stay']],
    ['2027-03-13', '', ['checkout stay', 'connector Harbourside Hotel -> Auckland', 'leg back', `zone Sydney ${M}2 h`]]
  ]);
});
