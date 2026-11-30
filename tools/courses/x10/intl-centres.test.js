'use strict';
/* node --test tools/courses/x10/intl-centres.test.js */
const test = require('node:test'), assert = require('node:assert');
const C = require('./intl-centres');

const RUH = `<table><tr><th>Course</th><th>Date</th><th>RUH / Internal Cost</th><th>External Cost</th></tr>
<tr><td>ATLS</td><td>17–18 Sep 2026</td><td>£800</td><td>£800</td></tr>
<tr><td>e-ALS</td><td>03-Dec-26</td><td>£300</td><td>£350</td></tr>
<tr><td>NLS</td><td>19-Mar-27</td><td>TBC</td><td>TBC</td></tr>
<tr><td>ATLS</td><td>04–05 Mar 2027</td><td>TBC</td><td>TBC</td></tr>
<tr><td>APLS</td><td>13–14 May 2027</td><td>TBC</td><td>TBC</td></tr></table>`;

test('RUH Bath table: e-ALS, NLS and ATLS rows; finished and APLS rows left out', () => {
  const r = C.parseRuh(RUH, { today: '2026-11-30' });
  assert.deepStrictEqual(r.sessions.map(s => [s.courseId, s.variant, s.start, s.end]), [
    ['rcuk-als', 'e-als', '2026-12-03', '2026-12-03'], ['rcuk-nls', 'full', '2027-03-19', '2027-03-19'], ['atls', 'full', '2027-03-04', '2027-03-05']]);
  assert.strictEqual(r.sessions[0].priceFrom, 350);
  assert.strictEqual(r.sessions[1].priceFrom, null);
  assert.strictEqual(r.sessions[2].datesQuote, 'ATLS | 04–05 Mar 2027');
});

test('the course owner\'s row wins on the same course, variant, start and town', () => {
  const r = C.parseRuh(RUH, { today: '2026-11-30' });
  const d = C.dropHeld(r.sessions, [{ courseId: 'rcuk-als', variant: 'e-als', start: '2026-12-03', city: 'Bath' }]);
  assert.strictEqual(d.dropped.length, 1);
  assert.strictEqual(d.kept.length, 2);
});

test('Cambridge PGMC listing: BSS row with price; staff-only rows skipped', () => {
  const html = ['Places Available', 'Basic Surgical Skills (BSS) 18-19 November 2027', 'Thu 18th Nov - Fri 19th Nov 2027', 'Level 1 Deakin Centre, Addenbrooke\'s Hospital, Cambridge', '£725.00',
    'Places Available', 'Basic Surgical Skills (BSS) CUH STAFF ONLY', 'Thu 2nd Dec 2027', 'Cambridge', '£0.00'].map(x => `<div>${x}</div>`).join('\n');
  const r = C.parseCpgmc(html, { today: '2026-11-30', pageUrl: 'https://cam-pgmc.ac.uk/courses' });
  assert.strictEqual(r.sessions.length, 1);
  assert.deepStrictEqual([r.sessions[0].courseId, r.sessions[0].start, r.sessions[0].end, r.sessions[0].priceFrom], ['bss', '2027-11-18', '2027-11-19', 725]);
});
