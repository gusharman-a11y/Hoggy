'use strict';
/* Courses wave 20: Academy of Sciences (AOS), Saudi Arabia (www.aos-ksa.com/en/course/N): one page per course with its accreditation
   ("Accredited By:"), attendance ("On-Site Courses"), target audience and an "Available Dates" table (From / to / City). The city
   cell may carry a note ("Riyadh (Online/Onsite (Hybrid)", "Riyadh ( Ramadan Timing )"); the city is its first word, which must
   be one we can name. Shared by courses14-groups.js (ATLS, AHA ACLS / PALS: ids courses14 owns) and courses20-groups.js.
   Prices are not taken: the page prints two numbers without a currency.
   rows(lines(u)) -> [{ start, end, city, cell, quote }] */
const MO = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
const CITY = { Riyadh: 'Riyadh', Jeddah: 'Jeddah', Dammam: 'Dammam', Damam: 'Dammam', Medina: 'Medina', Abha: 'Abha', Taif: 'Taif', Jazan: 'Jazan', Tabuk: 'Tabuk', Hail: 'Hail' };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const day = s => { const m = String(s).match(/^(\d{1,2})(?:st|nd|rd|th) (January|February|March|April|May|June|July|August|September|October|November|December) (20\d\d)$/); return m ? iso(m[3], MO[m[2]], m[1]) : null; };
function rows(L) {
  const out = [], i = L.findIndex((x, k) => x === 'From' && L[k + 1] === 'to' && L[k + 2] === 'City');
  if (i < 0) return out;
  for (let k = i + 3; k + 2 < L.length; k += 3) {
    const start = day(L[k]), end = day(L[k + 1]); if (!start || !end) break;
    const w = (L[k + 2].match(/^([A-Za-z]+)/) || [])[1], city = CITY[w] || null;
    out.push({ start, end, city, cell: L[k + 2], hybrid: /Hybrid/i.test(L[k + 2]), quote: [L[k], L[k + 1], L[k + 2]].join(' | ') });
  }
  return out;
}
/* "Accredited By:" names on the page, and the "Attendance" value */
function meta(L) {
  const a = L.indexOf('Accredited By:'), acc = [];
  if (a >= 0) for (let k = a + 1; k < a + 5 && /,$/.test(L[k]); k++) acc.push(L[k].replace(/,$/, ''));
  const t = L.indexOf('Attendance');
  return { accredited: acc, attendance: t >= 0 ? L[t + 1] : null, title: L[0] ? L[0].replace(/ \| Academy of Sciences$/, '') : null };
}
module.exports = { rows, meta, CITY };
