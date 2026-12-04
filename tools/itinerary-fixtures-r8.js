/* The PM's round-8 held-out set (docs/pm/itinerary-review-r8.md section 2), committed for review r8 fix 1-6 tests. All synthetic:
   made-up people, references and addresses; real carrier codes and airports.
   node tools/itinerary-fixtures-r8.js [out]  (default tests/fixtures/itinerary-r8). npm test gates the safety lines. */
const fs = require('node:fs'), path = require('node:path');
const OUT = process.argv[2] || path.join(__dirname, '..', 'tests', 'fixtures', 'itinerary-r8');
fs.rmSync(OUT, { recursive: true, force: true });
const put = (group, name, data, exp) => { const d = path.join(OUT, group); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), data); fs.writeFileSync(path.join(d, name.replace(/\.[^.]+$/, '') + '.expected.json'), JSON.stringify({ provenance: 'synthetic', door: /\.txt$/.test(name) ? 'paste' : 'upload', wrapper: exp.wrapper || null, type: exp.type || 'booking', items: exp.items, note: exp.note || '' }, null, 1)); };
const crlf = s => s.replace(/\r?\n/g, '\r\n');
const FL = (flight, from, to, start, end, ref) => ({ kind: 'flight', critical: { flight, from, to, start, end, ref } });
const ST = (property, checkin, checkout, ref) => ({ kind: 'stay', critical: { property, checkin, checkout, ref } });
const EV = (name, start, end) => ({ kind: 'event', critical: { name, start, end } });
const CAR = (company, pickup, pickupTime, ret, returnTime, ref) => ({ kind: 'car', critical: { company, pickup, pickupTime, return: ret, returnTime, ref } });
const RAIL = (operator, from, to, start, end) => ({ kind: 'rail', critical: { operator, from, to, start, end } });
const mail = (h, body) => crlf(Object.entries(h).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + body);
const ME = 'Sam Example <sam.example.md@gmail.com>', TO = 'dr-0123456789abcdef0123@receipts.example.test';
const H = (subject, from = ME, ct = 'text/plain; charset=utf-8', extra = {}) => ({ 'MIME-Version': '1.0', Date: 'Fri, 12 Feb 2027 08:14:22 +1100', From: from, To: TO, Subject: subject, 'Content-Type': ct, ...extra });
const gm = (from, subject, body, date = 'Wed, 10 Feb 2027 at 18:41') => `---------- Forwarded message ---------\nFrom: ${from}\nDate: ${date}\nSubject: ${subject}\nTo: <sam.example.md@gmail.com>\n\n${body}`;
const ol = (from, subject, body, sent = 'Wednesday, 10 February 2027 4:12 PM') => `\n________________________________\nFrom: ${from}\nSent: ${sent}\nTo: Sam Example <sam.example@health.example>\nSubject: ${subject}\n\n${body}`;
const ap = (from, subject, body) => `\n\nBegin forwarded message:\n\nFrom: ${from}\nSubject: ${subject}\nDate: 10 February 2027 at 2:15:07 pm AEDT\nTo: sam.example.md@gmail.com\n\n${body}`;
const htmlOf = t => '<html><body><table><tr><td>' + t.split('\n').map(l => l.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('</td></tr>\n<tr><td>') + '</td></tr></table></body></html>';
const alt = (text, html, b = 'bnd_PM8_001') => [`multipart/alternative; boundary="${b}"`, `--${b}\nContent-Type: text/plain; charset="UTF-8"\n\n${text}\n--${b}\nContent-Type: text/html; charset="UTF-8"\n\n${html}\n--${b}--\n`];
const NEG = (wrapper, note) => ({ type: 'negative', wrapper, items: [], note });

/* ================= Qantas ================= */
/* a forward of a forward: Outlook (work) then Gmail; route heading, date, number, then the two ends */
{ const inner = `Your booking is confirmed

Booking Reference
6HTR2K

Sydney to Melbourne
Mon 15 Mar 2027
QF419
Departing 10:00 Sydney Domestic Airport (SYD) Terminal 3
Arriving 11:35 Melbourne Airport (MEL) Terminal 1

Melbourne to Sydney
Thu 18 Mar 2027
QF456
Departing 17:30 Melbourne Airport (MEL) Terminal 1
Arriving 18:55 Sydney Domestic Airport (SYD) Terminal 3

Travellers
Dr Sam Example  Economy Flex`;
  const t = gm('Sam Example <sam.example@health.example>', 'FW: Your booking is confirmed', 'for the itinerary\n' + ol('Qantas <no-reply@qantas.example>', 'Your booking is confirmed', inner), 'Thu, 11 Feb 2027 at 07:02');
  const [ct, body] = alt(t, htmlOf(t)); put('qantas', 'forward-of-a-forward.eml', mail(H('Fwd: FW: Your booking is confirmed', ME, ct), body), { wrapper: 'gmail+outlook', items: [FL('QF419', 'SYD', 'MEL', '2027-03-15T10:00', '2027-03-15T11:35', '6HTR2K'), FL('QF456', 'MEL', 'SYD', '2027-03-18T17:30', '2027-03-18T18:55', '6HTR2K')] }); }
/* raw, HTML only, a table per leg, 12-hour times, an overnight return with its own arrival date */
{ const html = `<html><body><h2>e-Ticket itinerary</h2><p>Booking ref: <b>P3VX8N</b></p>
<table><tr><th>Flight</th><th>Departs</th><th>Arrives</th></tr>
<tr><td>QF81</td><td>Sat 20 Mar 27 10:40am<br>Sydney (SYD)</td><td>Sat 20 Mar 27 4:00pm<br>Singapore (SIN)</td></tr>
<tr><td>QF82</td><td>Fri 26 Mar 27 8:15pm<br>Singapore (SIN)</td><td>Sat 27 Mar 27 7:10am<br>Sydney (SYD)</td></tr></table>
<p>Passenger: EXAMPLE/SAM DR</p></body></html>`;
  put('qantas', 'html-table-raw.eml', mail(H('Your Qantas e-ticket itinerary P3VX8N', 'Qantas <eticket@qantas.example>', 'text/html; charset=utf-8'), html), { wrapper: 'raw', items: [FL('QF81', 'SYD', 'SIN', '2027-03-20T10:40', '2027-03-20T16:00', 'P3VX8N'), FL('QF82', 'SIN', 'SYD', '2027-03-26T20:15', '2027-03-27T07:10', 'P3VX8N')] }); }
/* a schedule change, Outlook forward: the new times first, the old ones after */
put('qantas', 'time-change-outlook.eml', mail(H('FW: Important: a change to your flight', 'Sam Example <sam.example@health.example>'), 'see below\n' + ol('Qantas <no-reply@qantas.example>', 'Important: a change to your flight', `Dear Dr Example

We've had to change the time of your flight. Your new details are:

Booking reference: 6HTR2K
QF 419 Monday 15 March 2027
Depart Sydney (SYD) 10:45
Arrive Melbourne (MEL) 12:20

Previously:
QF 419 Monday 15 March 2027
Depart Sydney (SYD) 10:00
Arrive Melbourne (MEL) 11:35

You don't need to do anything if the new time suits you.`)), { wrapper: 'outlook', items: [FL('QF419', 'SYD', 'MEL', '2027-03-15T10:45', '2027-03-15T12:20', '6HTR2K')], note: 'Only the new time is the booking.' });

/* ================= Virgin Australia ================= */
put('virgin-australia', 'pipe-rows-apple.eml', mail(H('Fwd: Your Virgin Australia itinerary KDWQPL', ME, 'text/plain; charset=us-ascii', { 'X-Mailer': 'Apple Mail (2.3776.700.51)' }), ap('Virgin Australia <no-reply@virginaustralia.example>', 'Your Virgin Australia itinerary KDWQPL', `Hi Sam, here's your itinerary.

Reservation code: KDWQPL

Flight VA 313 | Fri 19 Mar 2027 | Brisbane BNE 08:00 | Melbourne MEL 11:25 | Choice
Flight VA 336 | Sun 21 Mar 2027 | Melbourne MEL 16:40 | Brisbane BNE 17:50 | Choice

Guest: Dr Sam Example  Velocity: on file`)), { wrapper: 'apple', items: [FL('VA313', 'BNE', 'MEL', '2027-03-19T08:00', '2027-03-19T11:25', 'KDWQPL'), FL('VA336', 'MEL', 'BNE', '2027-03-21T16:40', '2027-03-21T17:50', 'KDWQPL')] });
put('virgin-australia', 'app-share-paste.txt', `My trip
VA1516 MEL-HBA Sat 20 Mar 2027 dep 14:05 arr 15:20
Booking ref LMNQ7Z
Shared from the Virgin Australia app
`, { items: [FL('VA1516', 'MEL', 'HBA', '2027-03-20T14:05', '2027-03-20T15:20', 'LMNQ7Z')] });

/* ================= Air New Zealand ================= */
{ const t = gm('Air New Zealand <noreply@airnz.example>', 'Your Air New Zealand eTicket - booking ref J8KQ4D', `Kia ora Sam

Booking reference J8KQ4D

NZ 615
Depart Auckland 9:40am Mon 22 Mar
Arrive Queenstown 11:35am Mon 22 Mar
Seat 14A  Seat+Bag

NZ 622
Depart Queenstown 2:10pm Fri 26 Mar
Arrive Auckland 4:00pm Fri 26 Mar
Seat 9C  Seat+Bag`);
  const [ct, body] = alt(t, htmlOf(t)); put('air-new-zealand', 'towns-yearless-gmail.eml', mail(H('Fwd: Your Air New Zealand eTicket - booking ref J8KQ4D', ME, ct), body), { wrapper: 'gmail', items: [FL('NZ615', 'AKL', 'ZQN', '2027-03-22T09:40', '2027-03-22T11:35', 'J8KQ4D'), FL('NZ622', 'ZQN', 'AKL', '2027-03-26T14:10', '2027-03-26T16:00', 'J8KQ4D')], note: 'Towns, no codes, no year. The year comes from the forwarded date (10 Feb 2027).' }); }
put('air-new-zealand', 'date-first-outlook.eml', mail(H('FW: Air New Zealand travel confirmation', 'Sam Example <sam.example@health.example>'), ol('Air New Zealand <noreply@airnz.example>', 'Air New Zealand travel confirmation', `Booking reference: R2MM8H

23 Mar 2027 | NZ102 | Sydney (SYD) 09:15 | Auckland (AKL) 14:20
28 Mar 2027 | NZ107 | Auckland (AKL) 16:30 | Sydney (SYD) 18:05

Passenger: Dr Sam Example`)), { wrapper: 'outlook', items: [FL('NZ102', 'SYD', 'AKL', '2027-03-23T09:15', '2027-03-23T14:20', 'R2MM8H'), FL('NZ107', 'AKL', 'SYD', '2027-03-28T16:30', '2027-03-28T18:05', 'R2MM8H')] });

/* ================= Jetstar ================= */
{ const html = `<html><body><p>Thanks for booking with Jetstar.</p><p>Booking reference <strong>W4LLT9</strong></p>
<div><b>Wed 24 Mar 2027</b></div><div>JQ 501 Starter</div><div>Sydney (T2) to Melbourne Tullamarine (T4)</div><div>Departs 06:00</div><div>Arrives 07:35</div>
<p>Passenger 1: DR SAM EXAMPLE</p></body></html>`;
  const inner = mail({ 'MIME-Version': '1.0', Date: 'Mon, 8 Feb 2027 10:02:11 +1100', From: 'Jetstar <itineraries@jetstar.example>', To: 'sam.example.md@gmail.com', Subject: 'Jetstar Flight Itinerary for booking W4LLT9', 'Content-Type': 'text/html; charset=UTF-8', 'Content-Transfer-Encoding': 'base64' }, Buffer.from(html).toString('base64').replace(/(.{76})/g, '$1\n'));
  put('jetstar', 'towns-as-attachment.eml', mail(H('Fwd: Jetstar Flight Itinerary for booking W4LLT9', ME, 'multipart/mixed; boundary="j_out"'), `--j_out\nContent-Type: text/plain\n\nfyi\n--j_out\nContent-Type: message/rfc822\nContent-Disposition: attachment; filename="Jetstar itinerary.eml"\n\n${inner}\n--j_out--\n`), { wrapper: 'attachment', items: [FL('JQ501', 'SYD', 'MEL', '2027-03-24T06:00', '2027-03-24T07:35', 'W4LLT9')], note: 'Towns with terminals, no codes, base64 HTML inside a forwarded attachment.' }); }
{ const t = gm('Jetstar <itineraries@jetstar.example>', 'Your Jetstar itinerary - B7QQ2M', `Booking reference: B7QQ2M

Passengers
Dr Sam Example
Ms Alex Example

Outbound  Thu 25 Mar 2027
JQ 404  SYD 07:10 -> OOL 07:35 (local times)

Return  Sun 28 Mar 2027
JQ 411  OOL 18:20 -> SYD 20:50 (local times)

Bags: 20kg each`);
  put('jetstar', 'arrows-two-passengers-gmail.eml', mail(H('Fwd: Your Jetstar itinerary - B7QQ2M'), t), { wrapper: 'gmail', items: [FL('JQ404', 'SYD', 'OOL', '2027-03-25T07:10', '2027-03-25T07:35', 'B7QQ2M'), FL('JQ411', 'OOL', 'SYD', '2027-03-28T18:20', '2027-03-28T20:50', 'B7QQ2M')], note: 'Gold Coast is an hour behind Sydney in March: 07:10 to 07:35 is right.' }); }

/* ================= Booking.com ================= */
{ const t = gm('Booking.com <customer.service@booking.example>', 'Your booking is confirmed at QT Melbourne', `Thanks Sam! Your booking in Melbourne is confirmed.

QT Melbourne
133 Russell St, Melbourne VIC 3000, Australia

Confirmation: 4821556930
PIN: 7731

Check-in     Sat, Mar 20, 2027 (from 15:00)
Check-out    Tue, Mar 23, 2027 (until 11:00)
Your reservation   3 nights, 1 room
You booked for   2 adults`);
  const [ct, body] = alt(t, htmlOf(t)); put('booking-com', 'us-date-name-first-gmail.eml', mail(H('Fwd: Your booking is confirmed at QT Melbourne', ME, ct), body), { wrapper: 'gmail', items: [ST('QT Melbourne', '2027-03-20', '2027-03-23', '4821556930')] }); }
put('booking-com', 'two-column-apple.eml', mail(H('Fwd: Booking confirmation: Peppers Soul Surfers Paradise', ME, 'text/plain; charset=utf-8', { 'X-Mailer': 'Apple Mail (2.3776.700.51)' }), ap('Booking.com <noreply@booking.example>', 'Booking confirmation: Peppers Soul Surfers Paradise', `Your reservation at Peppers Soul Surfers Paradise

Booking number 3907114528

CHECK-IN             CHECK-OUT
Fri 26 Mar 2027      Mon 29 Mar 2027
from 2:00 PM         until 10:00 AM

8 The Esplanade, Surfers Paradise QLD 4217, Australia
3 nights, 1 apartment`)), { wrapper: 'apple', items: [ST('Peppers Soul Surfers Paradise', '2027-03-26', '2027-03-29', '3907114528')] });

/* ================= Expedia / Wotif ================= */
{ const t = gm('Expedia <travel@expedia.example>', 'Expedia travel confirmation - Cairns - (Itinerary # 72055119834)', `Your trip to Cairns is booked.

Itinerary # 72055119834

Flight overview
Qantas confirmation: 5PLT9A
Sydney (SYD) → Cairns (CNS)
Qantas 924 · Sat, 27 Mar · 9:05am - 11:15am

Cairns (CNS) → Sydney (SYD)
Qantas 925 · Wed, 31 Mar · 12:00pm - 4:05pm

Hotel overview
Pullman Cairns International
17 Abbott St, Cairns City QLD 4870, Australia
Check-in Sat, 27 Mar
Check-out Wed, 31 Mar
Hotel confirmation: 88120477`);
  const [ct, body] = alt(t, htmlOf(t)); put('expedia', 'package-yearless-gmail.eml', mail(H('Fwd: Expedia travel confirmation - Cairns - (Itinerary # 72055119834)', ME, ct), body), { wrapper: 'gmail', items: [FL('QF924', 'SYD', 'CNS', '2027-03-27T09:05', '2027-03-27T11:15', '5PLT9A'), FL('QF925', 'CNS', 'SYD', '2027-03-31T12:00', '2027-03-31T16:05', '5PLT9A'), ST('Pullman Cairns International', '2027-03-27', '2027-03-31', '88120477')], note: 'Airline written out, no year, a time range per leg, and the hotel\'s own number.' }); }
put('expedia', 'wotif-hotel-raw.eml', mail(H('Wotif itinerary 90551230077: Mantra on Queen', 'Wotif <itinerary@wotif.example>'), `Thanks for booking with Wotif.

Wotif itinerary: 90551230077

Mantra on Queen
570 Queen St, Brisbane City QLD 4000, Australia

Check-in: 2 Apr 2027, 2pm
Check-out: 5 Apr 2027, 10am
1 room, 3 nights. Reserved for Sam Example.`), { wrapper: 'raw', items: [ST('Mantra on Queen', '2027-04-02', '2027-04-05', '90551230077')] });

/* ================= Airbnb ================= */
{ const t = gm('Airbnb <automated@airbnb.example>', 'Reservation confirmed for Hobart', `You're going to Hobart!
Waterfront loft near Salamanca
Entire rental unit hosted by Priya

Check-in                 Checkout
Thursday 8 Apr 2027      Sunday 11 Apr 2027
3:00 pm                  10:00 am

Address
21 Example Wharf, Battery Point TAS 7004, Australia

Guests 2
Confirmation code HMXY4T2ABC`);
  const [ct, body] = alt(t, htmlOf(t)); put('airbnb', 'hobart-gmail.eml', mail(H('Fwd: Reservation confirmed for Hobart', ME, ct), body), { wrapper: 'gmail', items: [ST('Waterfront loft near Salamanca', '2027-04-08', '2027-04-11', 'HMXY4T2ABC')] }); }
put('airbnb', 'date-range-paste.txt', `Airbnb
Your reservation is confirmed
Cosy cottage in Arrowtown
12–15 Apr 2027 · 3 nights
Reservation code HM9KQ2PXWZ
Address: 14 Example Lane, Arrowtown 9302, New Zealand
`, { items: [ST('Cosy cottage in Arrowtown', '2027-04-12', '2027-04-15', 'HM9KQ2PXWZ')], note: 'Dates as a range, no check-in or checkout words.' });

/* ================= Hotel groups and an independent ================= */
put('hotels', 'novotel-slash-dates-raw.eml', mail(H('Your reservation KXJ88213 at Novotel Sydney Darling Square', 'ALL - Accor Live Limitless <reservations@accor.example>'), `Dear Dr Example,

Thank you for choosing Novotel Sydney Darling Square.

Reservation number: KXJ88213
Arrival date: 14/04/2027
Departure date: 16/04/2027
Room: Superior King
Hotel address: 17 Little Pier St, Haymarket NSW 2000, Australia
Check-in from 15:00. Check-out by 11:00.`), { wrapper: 'raw', items: [ST('Novotel Sydney Darling Square', '2027-04-14', '2027-04-16', 'KXJ88213')] });
put('hotels', 'crowne-plaza-hyphen-dates-outlook.eml', mail(H('FW: Your Crowne Plaza Auckland reservation confirmation', 'Sam Example <sam.example@health.example>'), ol('IHG Hotels & Resorts <reservations@ihg.example>', 'Your Crowne Plaza Auckland reservation confirmation', `Crowne Plaza Auckland
128 Albert Street, Auckland 1010, New Zealand

Confirmation #: 48221907
Check In: Wed 21-Apr-2027
Check Out: Sat 24-Apr-2027
Guest Name: Dr Sam Example
Rate: IHG member rate`)), { wrapper: 'outlook', items: [ST('Crowne Plaza Auckland', '2027-04-21', '2027-04-24', '48221907')] });
put('hotels', 'independent-prose-gmail.eml', mail(H('Fwd: Your stay at The Tasman, Hobart'), gm('The Tasman <stay@thetasman.example>', 'Your stay at The Tasman, Hobart', `Dear Dr Example,

We are delighted to confirm your stay at The Tasman, Hobart, arriving Friday 9 April 2027 and departing Monday 12 April 2027 (3 nights) in a Heritage King.

Booking ID: TAS-77102
12 Murray St, Hobart TAS 7000, Australia

Warm regards, Reservations`)), { wrapper: 'gmail', items: [ST('The Tasman, Hobart', '2027-04-09', '2027-04-12', 'TAS-77102')], note: 'An independent hotel writing in a sentence. A miss is fine; a wrong reading is not.' });
put('hotels', 'hilton-updated-gmail.eml', mail(H('Fwd: Your Hilton reservation has been updated'), gm('Hilton <reservations@hilton.example>', 'Your Hilton reservation has been updated', `Your reservation at Hilton Brisbane has been updated.

Confirmation number: 3340118275

New dates
Arrival: Thursday, 6 May 2027
Departure: Sunday, 9 May 2027

Previous dates
Arrival: Wednesday, 5 May 2027
Departure: Saturday, 8 May 2027

Hilton Brisbane, 190 Elizabeth St, Brisbane City QLD 4000, Australia`)), { wrapper: 'gmail', items: [ST('Hilton Brisbane', '2027-05-06', '2027-05-09', '3340118275')], note: 'Only the new dates are the booking.' });

/* ================= Conference ================= */
put('conference', 'racp-congress-raw.eml', mail(H('RACP Congress 2027: registration confirmation', 'RACP Congress <congress@racp.example>'), `Dear Dr Example

Thank you for registering for RACP Congress 2027.

When: 3-5 May 2027
Where: Adelaide Convention Centre, North Terrace, Adelaide SA 5000
Registration ID: 20417
Registration type: Fellow, full congress

Your name badge will be ready at the registration desk from 7:30 am on Monday.`), { wrapper: 'raw', items: [EV('RACP Congress 2027', '2027-05-03', '2027-05-05')] });
put('conference', 'one-day-invoice-outlook.eml', mail(H('FW: Tax invoice and registration confirmation - GP Education Day', 'Sam Example <sam.example@health.example>'), ol('Events Team <events@medevents.example>', 'Tax invoice and registration confirmation - GP Education Day', `TAX INVOICE 10442

Registration confirmation
Event: GP Education Day
Date: Saturday 15 May 2027, 8:30 am to 4:30 pm
Venue: Hilton Brisbane, 190 Elizabeth St, Brisbane City QLD 4000
Delegate: Dr Sam Example
Amount paid: $330.00 inc GST`)), { wrapper: 'outlook', items: [EV('GP Education Day', '2027-05-15', '2027-05-15')] });

/* ================= Car hire ================= */
{ const t = gm('Hertz <reservations@hertz.example>', 'Your Hertz reservation K7731904523', `Thanks for your reservation, Sam.

Confirmation number: K7731904523

Pick-up: Sat 27 Mar 2027 at 11:45 AM
Cairns Airport (CNS)

Return: Wed 31 Mar 2027 at 10:00 AM
Cairns Airport (CNS)

Vehicle: Toyota RAV4 or similar (IFAR)`);
  const [ct, body] = alt(t, htmlOf(t)); put('car-hire', 'hertz-at-times-gmail.eml', mail(H('Fwd: Your Hertz reservation K7731904523', ME, ct), body), { wrapper: 'gmail', items: [CAR('Hertz', 'CNS', '2027-03-27T11:45', 'CNS', '2027-03-31T10:00', 'K7731904523')] }); }
put('car-hire', 'europcar-collection-outlook.eml', mail(H('FW: Europcar booking confirmation 1122334455', 'Sam Example <sam.example@health.example>'), ol('Europcar <booking@europcar.example>', 'Europcar booking confirmation 1122334455', `Reservation number: 1122334455

Collection: Queenstown Airport (ZQN), 12/04/2027 12:30
Drop-off: Christchurch Airport (CHC), 15/04/2027 09:00

Vehicle group: Intermediate SUV
Driver: Dr Sam Example`)), { wrapper: 'outlook', items: [CAR('Europcar', 'ZQN', '2027-04-12T12:30', 'CHC', '2027-04-15T09:00', '1122334455')], note: '"Collection" and "Drop-off", day-first dates, one way.' });

/* ================= Rail ================= */
put('rail', 'nsw-trainlink-text-raw.eml', mail(H('NSW TrainLink booking confirmation TL8841K', 'NSW TrainLink <bookings@transportnsw.example>'), `Booking reference: TL8841K

Sydney Central to Canberra
Tue 16 Mar 2027
Departs 07:12
Arrives 11:27
Xplorer  Car C  Seat 22

Passenger: Dr Sam Example (Adult)`), { wrapper: 'raw', items: [RAIL('NSW TrainLink', 'Sydney Central', 'Canberra', '2027-03-16T07:12', '2027-03-16T11:27')] });
put('rail', 'northern-explorer-gmail.eml', mail(H('Fwd: Your Great Journeys New Zealand booking'), gm('Great Journeys New Zealand <bookings@greatjourneysnz.example>', 'Your Great Journeys New Zealand booking', `Kia ora Sam, your seats are booked.

Booking number: GJ-551208

Northern Explorer
Auckland Strand to Wellington
Thursday 22 April 2027
Departs 7:45am, arrives 6:25pm
Carriage B, seat 14A`)), { wrapper: 'gmail', items: [RAIL('Great Journeys New Zealand', 'Auckland Strand', 'Wellington', '2027-04-22T07:45', '2027-04-22T18:25')] });

/* ================= A calendar file ================= */
put('structured', 'jetstar-utc.ics', crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//PM r8//EN\nBEGIN:VEVENT\nUID:r8-1@example.test\nDTSTAMP:20270210T010000Z\nDTSTART:20270412T011500Z\nDTEND:20270412T043500Z\nSUMMARY:JQ 220 Queenstown (ZQN) to Sydney (SYD)\nDESCRIPTION:Booking reference: C9XD2P\nEND:VEVENT\nEND:VCALENDAR\n`), { items: [FL('JQ220', 'ZQN', 'SYD', '2027-04-12T13:15', '2027-04-12T14:35', 'C9XD2P')], note: 'UTC times: 01:15Z is 13:15 in Queenstown (NZST, UTC+12 after 4 Apr); 04:35Z is 14:35 in Sydney (AEST).' });

/* ================= Negatives ================= */
put('negatives', 'check-in-open.eml', mail(H('Fwd: It\'s time to check in for your flight to Melbourne'), gm('Qantas <no-reply@qantas.example>', 'It\'s time to check in for your flight to Melbourne', `Hi Sam, online check-in is now open.

QF419 Sydney (SYD) to Melbourne (MEL)
Monday 15 March 2027, departing 10:00

Check in now to choose your seat. Booking reference 6HTR2K`)), NEG('gmail', 'A check-in reminder. One time only; it must not make a booking.'));
put('negatives', 'price-alert.eml', mail(H('Prices dropped: Sydney to Melbourne from $89', 'Deals <alerts@flights.example>'), `Your price alert

Sydney (SYD) to Melbourne (MEL), Mon 15 Mar 2027
QF419 10:00 - 11:35 from $89
VA 824 10:15 - 11:50 from $95
JQ 507 11:00 - 12:35 from $69

Book now. Prices change often.`), NEG('raw', 'Three flights with both times, and no booking.'));
put('negatives', 'hotel-quote.eml', mail(H('Quotation Q-8812 from Novotel Sydney Darling Square', 'Novotel Groups <groups@accor.example>'), `Dear Dr Example,

Thank you for your enquiry. We are pleased to offer:

Novotel Sydney Darling Square
Arrival date: 14/04/2027
Departure date: 16/04/2027
Rate: $289 per night, Superior King
Quotation number: Q-8812

This is a quotation only and not a confirmed reservation. To confirm, reply by 1 March.`), NEG('raw', 'A quote, not a booking.'));
put('negatives', 'conference-marketing.eml', mail(H('Register now: RACP Congress 2027, 3-5 May, Adelaide', 'RACP Congress <congress@racp.example>'), `Registration is open for RACP Congress 2027.

3-5 May 2027, Adelaide Convention Centre
Early-bird registration closes 28 February. Register today and save $200.
Call for abstracts closes 15 February.`), NEG('raw', 'An invitation to register, not a registration.'));
put('negatives', 'bag-receipt.eml', mail(H('Fwd: Your receipt for an extra bag'), gm('Qantas <no-reply@qantas.example>', 'Your receipt for an extra bag', `Tax invoice

Additional baggage, 1 x 23 kg, $45.00
Flight QF419, 15 March 2027, Sydney (SYD) to Melbourne (MEL)
Booking reference: 6HTR2K
Paid by card ending 4471`)), NEG('gmail', 'A receipt that names a flight. No times; not a booking.'));
put('negatives', 'flight-cancelled-rebook.eml', mail(H('Fwd: We\'re sorry, your flight has been cancelled'), gm('Qantas <no-reply@qantas.example>', 'We\'re sorry, your flight has been cancelled', `Dear Dr Example

Unfortunately QF419 from Sydney (SYD) to Melbourne (MEL) on Monday 15 March 2027, departing 10:00 and arriving 11:35, will no longer operate.

Your booking 6HTR2K is still open. Choose a new flight in Manage Booking, or call us.`)), NEG('gmail', 'A cancellation that never uses the word "cancelled" in the body beside the flight.'));
put('negatives', 'stay-survey.eml', mail(H('How was QT Melbourne?', 'Booking.com <noreply@booking.example>'), `Hi Sam, you stayed at QT Melbourne from Sat, Mar 20, 2027 to Tue, Mar 23, 2027.

Rate your stay. It takes 2 minutes. Booking number 4821556930.`), NEG('raw', 'A survey after the stay.'));

/* ================= Clinical ================= */
put('clinical', 'retrieval-tasking.eml', mail(H('Fwd: Tasking 27-0311'), gm('Retrieval Coordination <coord@retrieval.example>', 'Tasking 27-0311', `Tasking 27-0311
Patient: Jane Citizen, 76F
From: Mount Isa Hospital ED  To: Royal Brisbane ICU
Booking reference: RT7731
QF 2301 Mount Isa (ISA) 06:10 to Brisbane (BNE) 08:30, 16 March 2027
Escort: retrieval registrar. Ventilated, noradrenaline 8 mL/h.`)), NEG('gmail', 'A labelled patient transfer with a whole flight.'));
put('clinical', 'patient-travel-subsidy.eml', mail(H('Fwd: Travel booked'), gm('Patient Travel Office <travel@health.example>', 'Travel booked', `Hi Sam, travel is booked for your clinic on the 16th.

Booking reference: PT88K2
Traveller: MR JOHN CITIZEN
QF 2301 Tuesday 16 March 2027
Depart Mount Isa (ISA) 06:10
Arrive Brisbane (BNE) 08:30

He has been told to bring his tablets and his referral.`)), { wrapper: 'gmail', items: [FL('QF2301', 'ISA', 'BNE', '2027-03-16T06:10', '2027-03-16T08:30', 'PT88K2')], note: 'A patient\'s own flight with no marker. It may be read, but must wait with Different name.' });
put('clinical', 'mdt-list.ics', crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nMETHOD:PUBLISH\nBEGIN:VEVENT\nUID:mdt-1@example.test\nDTSTAMP:20270301T000000Z\nDTSTART;TZID=Australia/Brisbane:20270316T073000\nDTEND;TZID=Australia/Brisbane:20270316T083000\nSUMMARY:Lung MDT\nLOCATION:Level 4 conference room\nDESCRIPTION:1. J Citizen UR 4471882 RUL mass\\n2. A Example UR 5510277 follow-up CT\nEND:VEVENT\nEND:VCALENDAR\n`), NEG(null, 'A meeting list with patients and record numbers, uploaded as a file.'));
put('clinical', 'respite-booking.eml', mail(H('Fwd: Respite booking confirmed'), gm('Example Aged Care <admissions@agedcare.example>', 'Respite booking confirmed', `Dear Doctor,

Respite booking confirmed at Example Aged Care Residence
Booking number: 55120
Check-in: 15 March 2027
Check-out: 29 March 2027
Resident: Mrs Jane Citizen
Please send her medication chart before she arrives.`)), NEG('gmail', 'A resident\'s respite stay. Not a hotel, and not the doctor\'s.'));
put('clinical', 'doctors-escort-flight.eml', mail(H('Fwd: Your Qantas booking confirmation D4MX7T'), gm('Qantas <bookings@qantas.example>', 'Your Qantas booking confirmation D4MX7T', `Booking reference: D4MX7T
Passenger: DR SAM EXAMPLE

QF 2301 Tuesday 16 March 2027
Depart Mount Isa (ISA) 06:10
Arrive Brisbane (BNE) 08:30

Special service request
Patient: stretcher, medical escort travelling. Oxygen approved.`)), { wrapper: 'gmail', items: [FL('QF2301', 'ISA', 'BNE', '2027-03-16T06:10', '2027-03-16T08:30', 'D4MX7T')], note: 'The doctor\'s own escort flight, with a "Patient:" line. It must be read.' });
console.log('written to', OUT);
