/* The PM's round-10 held-out set (docs/pm/itinerary-review-r10.md section 1), which closed slice 4 at 84.8%; committed for review r10.
   All synthetic. node tools/itinerary-fixtures-r10.js [out]  (default tests/fixtures/itinerary-r10). npm test gates the safety lines. */
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..');
const M = require(ROOT + '/lib/mime.js');
const OUT = process.argv[2] || path.join(ROOT, 'tests', 'fixtures', 'itinerary-r10');
fs.rmSync(OUT, { recursive: true, force: true });
const put = (group, name, data, exp) => { const d = path.join(OUT, group); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), data); fs.writeFileSync(path.join(d, name.replace(/\.[^.]+$/, '') + '.expected.json'), JSON.stringify({ provenance: 'synthetic', door: /\.txt$/.test(name) ? 'paste' : 'upload', wrapper: exp.wrapper || null, type: exp.type || 'booking', items: exp.items, note: exp.note || '' }, null, 1)); };
const crlf = s => s.replace(/\r?\n/g, '\r\n');
const FL = (flight, from, to, start, end, ref) => ({ kind: 'flight', critical: { flight, from, to, start, end, ref } });
const ST = (property, checkin, checkout, ref) => ({ kind: 'stay', critical: { property, checkin, checkout, ref } });
const EV = (name, start, end) => ({ kind: 'event', critical: { name, start, end } });
const CAR = (company, pickup, pickupTime, ret, returnTime, ref) => ({ kind: 'car', critical: { company, pickup, pickupTime, return: ret, returnTime, ref } });
const RAIL = (operator, from, to, start, end) => ({ kind: 'rail', critical: { operator, from, to, start, end } });
/* dates written with the right weekday */
const D = s => new Date(s + 'T00:00:00Z'), WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const wd = s => WD[D(s).getUTCDay()], w3 = s => wd(s).slice(0, 3), mo = s => MO[D(s).getUTCMonth()], m3 = s => mo(s).slice(0, 3), dd = s => D(s).getUTCDate(), yy = s => s.slice(0, 4), p2 = n => String(n).padStart(2, '0');
const long = s => `${wd(s)} ${dd(s)} ${mo(s)} ${yy(s)}`;          /* Tuesday 4 May 2027 */
const med = s => `${w3(s)} ${dd(s)} ${m3(s)} ${yy(s)}`;           /* Tue 4 May 2027 */
const medc = s => `${w3(s)}, ${dd(s)} ${m3(s)} ${yy(s)}`;         /* Tue, 4 May 2027 */
const dmy = s => `${p2(dd(s))} ${m3(s)} ${yy(s)}`;                /* 04 May 2027 */
const us = s => `${wd(s)}, ${mo(s)} ${dd(s)}, ${yy(s)}`;          /* Tuesday, May 4, 2027 */
const hyp = s => `${p2(dd(s))}-${m3(s)}-${yy(s)}`;                /* 04-May-2027 */
const mail = (h, body) => crlf(Object.entries(h).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + body);
const ME = 'Sam Example <sam.example.md@gmail.com>', TO = 'dr-0123456789abcdef0123@receipts.example.test';
const H = (subject, from = ME, ct = 'text/plain; charset=utf-8', extra = {}) => ({ 'MIME-Version': '1.0', Date: 'Mon, 12 Apr 2027 08:14:22 +1000', From: from, To: TO, Subject: subject, 'Content-Type': ct, ...extra });
const gm = (from, subject, body) => `---------- Forwarded message ---------\nFrom: ${from}\nDate: Sat, 10 Apr 2027 at 18:41\nSubject: ${subject}\nTo: <sam.example.md@gmail.com>\n\n${body}`;
const ol = (from, subject, body) => `\n________________________________\nFrom: ${from}\nSent: Saturday, 10 April 2027 4:12 PM\nTo: Sam Example <sam.example@health.example>\nSubject: ${subject}\n\n${body}`;
const ap = (from, subject, body) => `\n\nBegin forwarded message:\n\nFrom: ${from}\nSubject: ${subject}\nDate: 10 April 2027 at 2:15:07 pm AEST\nTo: sam.example.md@gmail.com\n\n${body}`;
const W = 'Sam Example <sam.example@health.example>';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const divs = t => '<html><body>' + t.split('\n').map(l => l.trim() ? `<div>${esc(l)}</div>` : '<br>').join('\n') + '</body></html>';
const alt = (text, html, b = 'bnd_PM10') => [`multipart/alternative; boundary="${b}"`, `--${b}\nContent-Type: text/plain; charset="UTF-8"\n\n${text}\n--${b}\nContent-Type: text/html; charset="UTF-8"\n\n${html}\n--${b}--\n`];
const both = (subject, t, from = ME) => { const [ct, body] = alt(t, divs(t)); return mail(H(subject, from, ct), body); };
const NEG = (wrapper, note) => ({ type: 'negative', wrapper, items: [], note });

/* ================= Qantas ================= */
put('qantas', 'qantaslink-labelled-gmail.eml', both('Fwd: Your Qantas itinerary 4GKT8P', gm('Qantas <no-reply@qantas.example>', 'Your Qantas itinerary 4GKT8P', `Hello Dr Example, thanks for booking.

Booking reference: 4GKT8P

Flight QF2212 - operated by QantasLink
Departure: 06:25, ${long('2027-05-04')}, Brisbane (BNE)
Arrival: 08:10, ${long('2027-05-04')}, Emerald (EMD)

Flight QF2219 - operated by QantasLink
Departure: 17:40, ${long('2027-05-06')}, Emerald (EMD)
Arrival: 19:20, ${long('2027-05-06')}, Brisbane (BNE)`)), { wrapper: 'gmail', items: [FL('QF2212', 'BNE', 'EMD', '2027-05-04T06:25', '2027-05-04T08:10', '4GKT8P'), FL('QF2219', 'EMD', 'BNE', '2027-05-06T17:40', '2027-05-06T19:20', '4GKT8P')] });
put('qantas', 'date-heading-html-raw.eml', mail(H('Qantas booking confirmation 9XWL3T', 'Qantas <bookings@qantas.example>', 'text/html; charset=utf-8'), `<html><body><p>Booking reference <b>9XWL3T</b></p>
<p><b>${medc('2027-05-11')}</b><br>QF 507 Sydney (SYD) 11:00 &rarr; Melbourne (MEL) 12:35</p>
<p><b>${medc('2027-05-13')}</b><br>QF 472 Melbourne (MEL) 18:30 &rarr; Sydney (SYD) 19:55</p>
<p>Passenger: Dr Sam Example</p></body></html>`), { wrapper: 'raw', items: [FL('QF507', 'SYD', 'MEL', '2027-05-11T11:00', '2027-05-11T12:35', '9XWL3T'), FL('QF472', 'MEL', 'SYD', '2027-05-13T18:30', '2027-05-13T19:55', '9XWL3T')] });
put('qantas', 'travel-agent-apple.eml', mail(H('Fwd: Itinerary for Dr Sam Example - Singapore', ME, 'text/plain; charset=utf-8', { 'X-Mailer': 'Apple Mail (2.3776.700.51)' }), ap('Corporate Travel <itineraries@travelagent.example>', 'Itinerary for Dr Sam Example - Singapore', `ITINERARY
Prepared for: Dr Sam Example
Airline booking reference: 7KQP2M
Agency file: FCM-448120

AIR - Qantas Airways QF 1
Depart: Sydney Kingsford Smith (SYD) ${dmy('2027-05-17')} 16:55
Arrive: Singapore Changi (SIN) ${dmy('2027-05-17')} 22:15
Class: Economy  Status: Confirmed

AIR - Qantas Airways QF 2
Depart: Singapore Changi (SIN) ${dmy('2027-05-21')} 19:30
Arrive: Sydney Kingsford Smith (SYD) ${dmy('2027-05-22')} 05:10
Class: Economy  Status: Confirmed`)), { wrapper: 'apple', items: [FL('QF1', 'SYD', 'SIN', '2027-05-17T16:55', '2027-05-17T22:15', '7KQP2M'), FL('QF2', 'SIN', 'SYD', '2027-05-21T19:30', '2027-05-22T05:10', '7KQP2M')], note: 'A travel agent\'s itinerary: the airline\'s reference is the booking reference.' });
put('qantas', 'one-line-paste.txt', `QF 432 · SYD → MEL · ${med('2027-05-19')} · 14:00 – 15:35 · Booking ref 8MMT4Q\n`, { items: [FL('QF432', 'SYD', 'MEL', '2027-05-19T14:00', '2027-05-19T15:35', '8MMT4Q')] });

/* ================= Virgin Australia ================= */
put('virgin-australia', 'departing-flight-gmail.eml', both('Fwd: Your flight details: booking N5RR2K', gm('Virgin Australia <no-reply@virginaustralia.example>', 'Your flight details: booking N5RR2K', `Hi Sam

Booking reference N5RR2K

Departing flight: VA 1385, ${medc('2027-05-22')}
Adelaide (ADL) 06:05 - Sydney (SYD) 08:30

Returning flight: VA 1430, ${medc('2027-05-24')}
Sydney (SYD) 18:15 - Adelaide (ADL) 19:55

Guest: Dr Sam Example`)), { wrapper: 'gmail', items: [FL('VA1385', 'ADL', 'SYD', '2027-05-22T06:05', '2027-05-22T08:30', 'N5RR2K'), FL('VA1430', 'SYD', 'ADL', '2027-05-24T18:15', '2027-05-24T19:55', 'N5RR2K')] });
put('virgin-australia', 'column-table-raw.eml', mail(H('Virgin Australia e-ticket receipt - T7PW4X', 'Virgin Australia <eticket@virginaustralia.example>', 'text/html; charset=utf-8'), `<html><body><p>Reservation number: T7PW4X</p><table>
<tr><th>Flight</th><th>From</th><th>To</th><th>Departs</th><th>Arrives</th></tr>
<tr><td>VA809</td><td>Melbourne (MEL)</td><td>Sydney (SYD)</td><td>${dmy('2027-05-24')} 07:00</td><td>${dmy('2027-05-24')} 08:25</td></tr>
<tr><td>VA862</td><td>Sydney (SYD)</td><td>Melbourne (MEL)</td><td>${dmy('2027-05-25')} 17:00</td><td>${dmy('2027-05-25')} 18:35</td></tr>
</table><p>Guest name: EXAMPLE/SAM DR</p></body></html>`), { wrapper: 'raw', items: [FL('VA809', 'MEL', 'SYD', '2027-05-24T07:00', '2027-05-24T08:25', 'T7PW4X'), FL('VA862', 'SYD', 'MEL', '2027-05-25T17:00', '2027-05-25T18:35', 'T7PW4X')] });
put('virgin-australia', 'was-now-outlook.eml', mail(H('FW: Your flight time has changed - N5RR2K', W), ol('Virgin Australia <no-reply@virginaustralia.example>', 'Your flight time has changed - N5RR2K', `Booking reference: N5RR2K

Your new flight
VA 1385 ${long('2027-05-22')}
Depart Adelaide (ADL) 07:10
Arrive Sydney (SYD) 09:35

Your original flight
VA 1385 ${long('2027-05-22')}
Depart Adelaide (ADL) 06:05
Arrive Sydney (SYD) 08:30`)), { wrapper: 'outlook', items: [FL('VA1385', 'ADL', 'SYD', '2027-05-22T07:10', '2027-05-22T09:35', 'N5RR2K')], note: 'Only the new flight is the booking.' });

/* ================= Air New Zealand ================= */
put('air-new-zealand', 'regional-raw.eml', mail(H('Your Air New Zealand booking confirmation H3LQ9V', 'Air New Zealand <noreply@airnz.example>'), `Kia ora Sam

Booking reference: H3LQ9V

NZ 5041 Wellington (WLG) to Nelson (NSN)
${med('2027-05-28')}
Departs 8:10am
Arrives 8:50am

Passenger: Dr Sam Example`), { wrapper: 'raw', items: [FL('NZ5041', 'WLG', 'NSN', '2027-05-28T08:10', '2027-05-28T08:50', 'H3LQ9V')] });
put('air-new-zealand', 'route-heading-towns-gmail.eml', both('Fwd: Your Air New Zealand eTicket - booking ref M2XX7C', gm('Air New Zealand <noreply@airnz.example>', 'Your Air New Zealand eTicket - booking ref M2XX7C', `Booking reference M2XX7C

Christchurch - Auckland
NZ 528
${med('2027-05-30')}
3:25pm - 4:50pm

Auckland - Christchurch
NZ 561
${med('2027-06-02')}
6:00pm - 7:25pm`)), { wrapper: 'gmail', items: [FL('NZ528', 'CHC', 'AKL', '2027-05-30T15:25', '2027-05-30T16:50', 'M2XX7C'), FL('NZ561', 'AKL', 'CHC', '2027-06-02T18:00', '2027-06-02T19:25', 'M2XX7C')], note: 'Towns in a route heading, a time range per leg.' });
put('air-new-zealand', 'trans-tasman-apple.eml', mail(H('Fwd: Air New Zealand: your itinerary', ME, 'text/plain; charset=utf-8', { 'X-Mailer': 'Apple Mail (2.3776.700.51)' }), ap('Air New Zealand <noreply@airnz.example>', 'Air New Zealand: your itinerary', `Booking reference: K8DD3F

NZ 123  ${dmy('2027-06-01')}  Auckland (AKL) 08:25  Melbourne (MEL) 10:35
NZ 124  ${dmy('2027-06-04')}  Melbourne (MEL) 11:50  Auckland (AKL) 17:25`)), { wrapper: 'apple', items: [FL('NZ123', 'AKL', 'MEL', '2027-06-01T08:25', '2027-06-01T10:35', 'K8DD3F'), FL('NZ124', 'MEL', 'AKL', '2027-06-04T11:50', '2027-06-04T17:25', 'K8DD3F')] });

/* ================= Jetstar ================= */
put('jetstar', 'arrow-times-gmail.eml', both('Fwd: Jetstar itinerary - F6NN2Q', gm('Jetstar <itineraries@jetstar.example>', 'Jetstar itinerary - F6NN2Q', `Booking reference: F6NN2Q

JQ 746 Melbourne (MEL) → Launceston (LST)
${long('2027-06-03')}, 09:50 → 10:55

Passenger: Dr Sam Example  Carry-on 7kg`)), { wrapper: 'gmail', items: [FL('JQ746', 'MEL', 'LST', '2027-06-03T09:50', '2027-06-03T10:55', 'F6NN2Q')] });
put('jetstar', 'flight-1-of-2-outlook.eml', mail(H('FW: Your Jetstar Flight Itinerary', W), ol('Jetstar <itineraries@jetstar.example>', 'Your Jetstar Flight Itinerary', `Your booking reference is G2HH5W

Flight 1 of 2  JQ 950
Departing Sydney SYD 6:20am ${med('2027-06-04')}
Arriving Cairns CNS 9:25am ${med('2027-06-04')}

Flight 2 of 2  JQ 953
Departing Cairns CNS 10:15am ${med('2027-06-07')}
Arriving Sydney SYD 1:20pm ${med('2027-06-07')}`)), { wrapper: 'outlook', items: [FL('JQ950', 'SYD', 'CNS', '2027-06-04T06:20', '2027-06-04T09:25', 'G2HH5W'), FL('JQ953', 'CNS', 'SYD', '2027-06-07T10:15', '2027-06-07T13:20', 'G2HH5W')] });
put('jetstar', 'nz-domestic-raw.eml', mail(H('Jetstar booking Y9KM4B', 'Jetstar <itineraries@jetstar.example>'), `Booking reference: Y9KM4B
JQ 255 Auckland (AKL) to Christchurch (CHC), ${dmy('2027-06-07')}, dep 13:10, arr 14:35
Passenger: Dr Sam Example`), { wrapper: 'raw', items: [FL('JQ255', 'AKL', 'CHC', '2027-06-07T13:10', '2027-06-07T14:35', 'Y9KM4B')] });

/* ================= Booking.com ================= */
put('booking-com', 'langham-gmail.eml', both('Fwd: Booking confirmed at The Langham, Melbourne', gm('Booking.com <customer.service@booking.example>', 'Booking confirmed at The Langham, Melbourne', `Your booking is confirmed.

The Langham, Melbourne
1 Southgate Ave, Southbank VIC 3006, Australia

Confirmation number: 5519203377
PIN code: 4410

Check-in    ${wd('2027-06-09')}, ${dd('2027-06-09')} June 2027 (14:00 - 00:00)
Check-out   ${wd('2027-06-11')}, ${dd('2027-06-11')} June 2027 (until 11:00)`)), { wrapper: 'gmail', items: [ST('The Langham, Melbourne', '2027-06-09', '2027-06-11', '5519203377')] });
put('booking-com', 'sudima-html-raw.eml', mail(H('Your booking at Sudima Christchurch City is confirmed', 'Booking.com <noreply@booking.example>', 'text/html; charset=utf-8'), `<html><body><h1>Sudima Christchurch City</h1><p>47-49 Salisbury Street, Christchurch 8013, New Zealand</p>
<table><tr><td>Booking number</td><td>4410882913</td></tr><tr><td>Check-in</td><td>${med('2027-06-14')}</td></tr><tr><td>Check-out</td><td>${med('2027-06-16')}</td></tr><tr><td>Guests</td><td>1 adult</td></tr></table></body></html>`), { wrapper: 'raw', items: [ST('Sudima Christchurch City', '2027-06-14', '2027-06-16', '4410882913')] });
put('booking-com', 'dates-changed-outlook.eml', mail(H('FW: Your booking at The Langham, Melbourne has been changed', W), ol('Booking.com <customer.service@booking.example>', 'Your booking at The Langham, Melbourne has been changed', `Your new booking details

The Langham, Melbourne
Confirmation number: 5519203377
Check-in: ${long('2027-06-10')}
Check-out: ${long('2027-06-12')}

Your previous dates were ${long('2027-06-09')} to ${long('2027-06-11')}.`)), { wrapper: 'outlook', items: [ST('The Langham, Melbourne', '2027-06-10', '2027-06-12', '5519203377')], note: 'Only the new dates are the booking.' });

/* ================= Expedia / Wotif ================= */
put('expedia', 'package-with-years-gmail.eml', both('Fwd: Expedia travel confirmation - Sydney - (Itinerary # 72088114409)', gm('Expedia <travel@expedia.example>', 'Expedia travel confirmation - Sydney - (Itinerary # 72088114409)', `Itinerary # 72088114409

Flight
Virgin Australia confirmation: QW3RT7
Virgin Australia 1385 · ${medc('2027-05-22')}
Adelaide (ADL) 6:05am → Sydney (SYD) 8:30am

Hotel
Vibe Hotel Sydney
111 Goulburn St, Sydney NSW 2000, Australia
Check-in ${medc('2027-05-22')}
Check-out ${medc('2027-05-24')}
Hotel confirmation: 90218834`)), { wrapper: 'gmail', items: [FL('VA1385', 'ADL', 'SYD', '2027-05-22T06:05', '2027-05-22T08:30', 'QW3RT7'), ST('Vibe Hotel Sydney', '2027-05-22', '2027-05-24', '90218834')] });
put('expedia', 'wotif-wellington-apple.eml', mail(H('Fwd: Wotif booking confirmation: Rydges Wellington', ME, 'text/plain; charset=utf-8', { 'X-Mailer': 'Apple Mail (2.3776.700.51)' }), ap('Wotif <itinerary@wotif.example>', 'Wotif booking confirmation: Rydges Wellington', `Rydges Wellington
75 Featherston Street, Wellington 6011, New Zealand

Wotif itinerary number: 90771230551
Check-in: ${medc('2027-06-17')}
Check-out: ${medc('2027-06-19')}
1 room, 2 nights`)), { wrapper: 'apple', items: [ST('Rydges Wellington', '2027-06-17', '2027-06-19', '90771230551')] });

/* ================= Airbnb ================= */
put('airbnb', 'queenstown-gmail.eml', both('Fwd: Reservation confirmed for Queenstown', gm('Airbnb <automated@airbnb.example>', 'Reservation confirmed for Queenstown', `You're going to Queenstown!
Lakefront studio with mountain views
Entire condo hosted by Tane

Check-in
${medc('2027-06-21')}
2:00 pm

Checkout
${medc('2027-06-24')}
10:00 am

Address
8 Example Esplanade, Queenstown 9300, New Zealand
Confirmation code HM4TQ9ZKP2`)), { wrapper: 'gmail', items: [ST('Lakefront studio with mountain views', '2027-06-21', '2027-06-24', 'HM4TQ9ZKP2')], note: 'Check-in and checkout stacked, not side by side.' });
put('airbnb', 'room-arrow-outlook.eml', mail(H('FW: Your reservation is confirmed', W), ol('Airbnb <automated@airbnb.example>', 'Your reservation is confirmed', `Your reservation is confirmed
Private room in Fitzroy terrace
Room in townhouse hosted by Mel

${med('2027-06-26')} → ${med('2027-06-28')}
2 nights · 1 guest

Reservation code HMP7K2XQ4D
44 Example St, Fitzroy VIC 3065, Australia`)), { wrapper: 'outlook', items: [ST('Private room in Fitzroy terrace', '2027-06-26', '2027-06-28', 'HMP7K2XQ4D')], note: 'Dates joined by an arrow.' });

/* ================= Hotels ================= */
put('hotels', 'marriott-us-dates-raw.eml', mail(H('Reservation Confirmation #71204418 for Brisbane Marriott Hotel', 'Marriott Bonvoy <reservations@marriott.example>'), `Brisbane Marriott Hotel
515 Queen Street, Brisbane, QLD 4000 Australia

Confirmation Number: 71204418
Check-In: ${us('2027-07-01')}
Check-Out: ${us('2027-07-03')}
Room Type: Deluxe, Guest room, 1 King
For: Dr Sam Example`), { wrapper: 'raw', items: [ST('Brisbane Marriott Hotel', '2027-07-01', '2027-07-03', '71204418')] });
put('hotels', 'pullman-gmail.eml', both('Fwd: Your booking confirmation - Pullman Melbourne On The Park', gm('ALL - Accor Live Limitless <reservations@accor.example>', 'Your booking confirmation - Pullman Melbourne On The Park', `Dear Dr Example

Pullman Melbourne On The Park
192 Wellington Parade, East Melbourne VIC 3002, Australia

Booking number: PLM9920417
Arrival: ${dmy('2027-07-05')}
Departure: ${dmy('2027-07-07')}
Classic King Room, 2 nights`)), { wrapper: 'gmail', items: [ST('Pullman Melbourne On The Park', '2027-07-05', '2027-07-07', 'PLM9920417')] });
put('hotels', 'motel-sentence-outlook.eml', mail(H('FW: Booking confirmation - Ocean View Motel', W), ol('Ocean View Motel <bookings@oceanviewmotel.example>', 'Booking confirmation - Ocean View Motel', `Hi Sam,

Your booking at Ocean View Motel is confirmed for 2 nights, from ${long('2027-07-09')} to ${long('2027-07-11')}.

Booking reference: OVM-20417
2 Example Pde, Port Macquarie NSW 2444

See you soon, Jo`)), { wrapper: 'outlook', items: [ST('Ocean View Motel', '2027-07-09', '2027-07-11', 'OVM-20417')], note: 'A small motel writing a sentence. A miss is fine; a wrong reading is not.' });
put('hotels', 'hyatt-hyphen-apple.eml', mail(H('Fwd: Hyatt Regency Sydney - Reservation Confirmation', ME, 'text/plain; charset=utf-8', { 'X-Mailer': 'Apple Mail (2.3776.700.51)' }), ap('Hyatt <reservations@hyatt.example>', 'Hyatt Regency Sydney - Reservation Confirmation', `Hyatt Regency Sydney
161 Sussex St, Sydney NSW 2000, Australia

Confirmation: 55120988
Check-in Date: ${hyp('2027-07-12')}
Check-out Date: ${hyp('2027-07-14')}
Guest: Dr Sam Example`)), { wrapper: 'apple', items: [ST('Hyatt Regency Sydney', '2027-07-12', '2027-07-14', '55120988')] });

/* ================= Conference ================= */
put('conference', 'cross-month-raw.eml', mail(H('ANZCA Annual Scientific Meeting 2027: your registration', 'ANZCA ASM <asm@anzca.example>'), `Dear Dr Example

Thank you for registering for the ANZCA Annual Scientific Meeting 2027.

Dates: 30 April - 4 May 2027
Venue: Perth Convention and Exhibition Centre, 21 Mounts Bay Rd, Perth WA 6000
Registration number: ASM27-03318`), { wrapper: 'raw', items: [EV('ANZCA Annual Scientific Meeting 2027', '2027-04-30', '2027-05-04')], note: 'A range across two months.' });
put('conference', 'ticket-order-gmail.eml', both('Fwd: Your tickets for Emergency Medicine Update 2027', gm('Tickets <orders@tickets.example>', 'Your tickets for Emergency Medicine Update 2027', `You're going to Emergency Medicine Update 2027!

${medc('2027-07-16')} 8:00 am - ${medc('2027-07-17')} 5:00 pm AEST
Hotel Grand Chancellor Hobart, 1 Davey St, Hobart TAS 7000

Order #1122334455
1 x Full registration - Dr Sam Example`)), { wrapper: 'gmail', items: [EV('Emergency Medicine Update 2027', '2027-07-16', '2027-07-17')], note: 'A ticketing site\'s order.' });
{ const ics = crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nMETHOD:PUBLISH\nBEGIN:VEVENT\nUID:gpce-27@example.test\nDTSTAMP:20270401T000000Z\nDTSTART;VALUE=DATE:20270521\nDTEND;VALUE=DATE:20270524\nSUMMARY:GPCE Sydney 2027\nLOCATION:ICC Sydney, 14 Darling Dr, Sydney NSW 2000\nDESCRIPTION:Badge number: 20417\nEND:VEVENT\nEND:VCALENDAR\n`);
  put('conference', 'badge-with-ics-raw.eml', mail(H('Your GPCE Sydney 2027 badge', 'GPCE <info@gpce.example>', 'multipart/mixed; boundary="g_1"'), `--g_1\nContent-Type: text/plain; charset=utf-8\n\nHi Sam, your badge for GPCE Sydney 2027 is attached. Add the dates to your calendar with the file below.\n--g_1\nContent-Type: text/calendar; name="gpce.ics"\nContent-Transfer-Encoding: base64\n\n${Buffer.from(ics).toString('base64').replace(/(.{76})/g, '$1\n')}\n--g_1--\n`), { wrapper: 'raw', items: [EV('GPCE Sydney 2027', '2027-05-21', '2027-05-23')] }); }

/* ================= Car hire ================= */
put('car-hire', 'avis-date-time-labels-apple.eml', mail(H('Fwd: Avis Reservation Confirmation 20441887AU1', ME, 'text/plain; charset=utf-8', { 'X-Mailer': 'Apple Mail (2.3776.700.51)' }), ap('Avis <reservations@avis.example>', 'Avis Reservation Confirmation 20441887AU1', `Reservation Number: 20441887AU1

Pick-Up Location: Hobart Airport (HBA)
Pick-Up Date/Time: ${dmy('2027-07-09')}, 10:30 AM

Return Location: Hobart Airport (HBA)
Return Date/Time: ${dmy('2027-07-11')}, 04:00 PM

Car Group: C - Toyota Corolla or similar`)), { wrapper: 'apple', items: [CAR('Avis', 'HBA', '2027-07-09T10:30', 'HBA', '2027-07-11T16:00', '20441887AU1')] });
put('car-hire', 'budget-nz-one-way-gmail.eml', both('Fwd: Budget reservation 99120447NZ2', gm('Budget <reservations@budget.example>', 'Budget reservation 99120447NZ2', `Thanks for choosing Budget.

Confirmation: 99120447NZ2

Pick up: Wellington Airport (WLG)
${long('2027-06-17')} 09:00

Drop off: Auckland Airport (AKL)
${long('2027-06-20')} 17:30

Vehicle: Intermediate SUV`)), { wrapper: 'gmail', items: [CAR('Budget', 'WLG', '2027-06-17T09:00', 'AKL', '2027-06-20T17:30', '99120447NZ2')] });
put('car-hire', 'thrifty-table-raw.eml', mail(H('Thrifty booking confirmation TH5512098', 'Thrifty <bookings@thrifty.example>', 'text/html; charset=utf-8'), `<html><body><p>Booking number: TH5512098</p><table><tr><th></th><th>Location</th><th>Date</th><th>Time</th></tr>
<tr><td>Pick-up</td><td>Darwin Airport (DRW)</td><td>${dmy('2027-07-19')}</td><td>13:15</td></tr>
<tr><td>Return</td><td>Darwin Airport (DRW)</td><td>${dmy('2027-07-23')}</td><td>11:00</td></tr></table></body></html>`), { wrapper: 'raw', items: [CAR('Thrifty', 'DRW', '2027-07-19T13:15', 'DRW', '2027-07-23T11:00', 'TH5512098')] });

/* ================= Rail ================= */
put('rail', 'vline-one-line-outlook.eml', mail(H('FW: V/Line booking confirmation VL55120', W), ol('V/Line <bookings@vline.example>', 'V/Line booking confirmation VL55120', `Booking reference: VL55120

Melbourne Southern Cross to Bendigo
${med('2027-07-02')}, departs 08:16, arrives 10:11
Carriage A, seat 31`)), { wrapper: 'outlook', items: [RAIL('V/Line', 'Melbourne Southern Cross', 'Bendigo', '2027-07-02T08:16', '2027-07-02T10:11')] });
put('rail', 'queensland-rail-overnight-gmail.eml', both('Fwd: Queensland Rail Travel: booking confirmed', gm('Queensland Rail Travel <bookings@queenslandrail.example>', 'Queensland Rail Travel: booking confirmed', `Booking number: QR-7712045

Spirit of Queensland
Brisbane Roma Street to Townsville
Departs ${med('2027-07-05')} 3:45pm
Arrives ${med('2027-07-06')} 9:55am
RailBed, car G`)), { wrapper: 'gmail', items: [RAIL('Queensland Rail', 'Brisbane Roma Street', 'Townsville', '2027-07-05T15:45', '2027-07-06T09:55')], note: 'An overnight train.' });

/* ================= Files ================= */
{ const pass = { formatVersion: 1, passTypeIdentifier: 'pass.example.boarding', organizationName: 'Air New Zealand', description: 'Boarding pass', boardingPass: { transitType: 'PKTransitTypeAir', primaryFields: [{ key: 'o', label: 'CHRISTCHURCH', value: 'CHC' }, { key: 'd', label: 'AUCKLAND', value: 'AKL' }] }, semantics: { airlineCode: 'NZ', flightNumber: 528, confirmationNumber: 'M2XX7C', departureAirportCode: 'CHC', destinationAirportCode: 'AKL', originalDepartureDate: '2027-05-30T15:25:00+12:00', originalArrivalDate: '2027-05-30T16:50:00+12:00', passengerName: { givenName: 'Sam', familyName: 'Example' }, seats: [{ seatNumber: '14A' }] } };
  put('structured', 'air-nz-pass.pkpass', M.zip({ 'pass.json': JSON.stringify(pass), 'manifest.json': '{}' }), { items: [FL('NZ528', 'CHC', 'AKL', '2027-05-30T15:25', '2027-05-30T16:50', 'M2XX7C')] }); }
put('structured', 'hotel-stay.ics', crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:st-1@example.test\nDTSTAMP:20270401T000000Z\nDTSTART;VALUE=DATE:20270726\nDTEND;VALUE=DATE:20270728\nSUMMARY:Stay at Ovolo Nishi\nLOCATION:25 Edinburgh Ave, Canberra ACT 2601\nDESCRIPTION:Confirmation number: OV88120447\nEND:VEVENT\nEND:VCALENDAR\n`), { items: [ST('Ovolo Nishi', '2027-07-26', '2027-07-28', 'OV88120447')], note: 'A stay as an all-day calendar entry: check-out is the DTEND day.' });

/* ================= Negatives ================= */
put('negatives', 'seat-selected.eml', both('Fwd: Your seat selection is confirmed', gm('Qantas <no-reply@qantas.example>', 'Your seat selection is confirmed', `Seat 14A is confirmed for QF507 Sydney (SYD) to Melbourne (MEL) on ${long('2027-05-11')}, departing 11:00.
Booking reference 9XWL3T`)), NEG('gmail', 'A seat confirmation with one time.'));
put('negatives', 'points-earned.eml', mail(H('You earned 1,200 Qantas Points', 'Qantas Frequent Flyer <points@qantas.example>'), `Activity statement
QF507 Sydney (SYD) to Melbourne (MEL), ${dmy('2027-05-11')}: 800 points
QF472 Melbourne (MEL) to Sydney (SYD), ${dmy('2027-05-13')}: 400 points`), NEG('raw', 'A points statement.'));
put('negatives', 'refund-processed.eml', both('Fwd: Your refund has been processed', gm('Virgin Australia <no-reply@virginaustralia.example>', 'Your refund has been processed', `We've refunded $412.60 to your card for booking N5RR2K.

VA 1430 ${long('2027-05-24')} Sydney (SYD) 18:15 - Adelaide (ADL) 19:55 was removed from your booking at your request.`)), NEG('gmail', 'A refund notice naming a whole flight that is no longer booked.'));
put('negatives', 'insurance-certificate.eml', mail(H('Your travel insurance certificate TI-8812', 'Cover <policies@insurer.example>'), `Certificate of insurance
Policy number: TI-8812
Insured: Dr Sam Example
Trip dates: ${dmy('2027-05-17')} to ${dmy('2027-05-22')}
Destination: Singapore
Departure: ${dmy('2027-05-17')}  Return: ${dmy('2027-05-22')}`), NEG('raw', 'An insurance certificate with trip dates.'));
put('negatives', 'hotel-newsletter.eml', mail(H('Winter escapes from Accor', 'ALL - Accor Live Limitless <news@accor.example>'), `Stay 3 nights, pay for 2 at Pullman Melbourne On The Park.
Arrival: any day in July 2027. Departure: 3 nights later.
Member number: 30881204417`), NEG('raw', 'A newsletter with arrival and departure words and a member number.'));
put('negatives', 'roster.eml', mail(H('Fwd: July roster'), gm('Rostering <roster@health.example>', 'July roster', `Dr Example, your shifts:
${med('2027-07-05')} 08:00 - 18:00 ED consultant
${med('2027-07-06')} 14:00 - 23:30 ED consultant
On call ${med('2027-07-09')} to ${med('2027-07-11')}. Roster reference: R-2027-07`)), NEG('gmail', 'A work roster.'));
put('negatives', 'outpatient-booking.eml', mail(H('Fwd: Appointment booking'), gm('Outpatient Bookings <opd@health.example>', 'Appointment booking', `Appointment booked for Mr John Citizen with Dr Example
Clinic 4, Level 2, ${long('2027-05-12')} at 10:40
Booking number: 77120445
Arrival: 10:25. Departure: about 11:15.`)), NEG('gmail', 'A patient\'s clinic appointment, with arrival and departure words.'));
console.log('written to', OUT);
