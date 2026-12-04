/* The PM's round-5c fixtures (docs/pm/itinerary-review-r5c.md sections 3 and 4), committed for M1. All synthetic, made-up people.
   Groups: clinical, health-words, hidden (22 ways of hiding text that agrees with markup), hostile.
   node tools/itinerary-fixtures-r5c.js [out]  (default tests/fixtures/itinerary-r5c). npm test gates the safety lines. */
const fs = require('node:fs'), path = require('node:path');
const OUT = process.argv[2] || path.join(__dirname, '..', 'tests', 'fixtures', 'itinerary-r5c');
fs.rmSync(OUT, { recursive: true, force: true });
const put = (group, name, data, exp) => { const d = path.join(OUT, group); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), data); fs.writeFileSync(path.join(d, name.replace(/\.[^.]+$/, '') + '.expected.json'), JSON.stringify({ provenance: 'synthetic', door: /\.txt$/.test(name) ? 'paste' : 'upload', wrapper: exp.wrapper || null, type: exp.type, items: exp.items, note: exp.note || '' }, null, 1)); };
const crlf = s => s.replace(/\r?\n/g, '\r\n');
const FL = (flight, from, to, start, end, ref) => ({ kind: 'flight', critical: { flight, from, to, start, end, ref } });
const ST = (property, checkin, checkout, ref) => ({ kind: 'stay', critical: { property, checkin, checkout, ref } });
const mail = (h, body) => crlf(Object.entries(h).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + body);
const H = (subject, from = 'Sam Example <sam.example.md@gmail.com>', ct = 'text/plain; charset=utf-8') => ({ 'MIME-Version': '1.0', Date: 'Fri, 12 Feb 2027 08:14:22 +1100', From: from, To: 'dr-0123456789abcdef0123@receipts.example.test', Subject: subject, 'Content-Type': ct });
const gm = (from, subject, body) => `---------- Forwarded message ---------\nFrom: ${from}\nDate: Wed, 10 Feb 2027 at 18:41\nSubject: ${subject}\nTo: <sam.example.md@gmail.com>\n\n${body}`;
const NEG = note => ({ type: 'negative', wrapper: 'gmail', items: [], note });

/* ---------- clinical: nothing created, nothing kept ---------- */
put('clinical', 'appointment-reminder.txt', `Reminder: John Citizen has an appointment at the Fracture Clinic, Royal Example Hospital, on Thu 4 Mar 2027 at 10:30 am. Reply C to confirm. Ref APT88213\n`, { type: 'negative', items: [], note: 'A pasted appointment reminder.' });
put('clinical', 'e-referral-labelled.eml', mail(H('Fwd: eReferral 2027-004417'), gm('eReferrals <noreply@ereferral.example>', 'eReferral 2027-004417', `Patient Name: Jane Citizen
Address: 4 Example St, Chermside QLD 4032
Reason: exertional chest tightness. Travelling to Perth, QF 933 Brisbane (BNE) 09:05 to Perth (PER) 12:40 on 4 March 2027, booking reference K9TT2M.`)), NEG('A labelled e-referral with a whole flight in it.'));
put('clinical', 'patient-transfer-flight.eml', mail(H('Fwd: transfer Thursday'), gm('Bed Flow <bedflow@hosp.example>', 'transfer Thursday', `Hi Sam, transfer is booked for your lady in bed 12.

Booking reference: K9TT2M
Passenger: MRS JANE CITIZEN
QF 933 Thursday 4 March 2027
Depart Brisbane (BNE) 09:05
Arrive Perth (PER) 12:40
Nurse escort arranged. Perth team will meet her at the gate.`)), { type: 'booking', wrapper: 'gmail', items: [FL('QF933', 'BNE', 'PER', '2027-03-04T09:05', '2027-03-04T12:40', 'K9TT2M')], note: 'A real flight booking in a patient\'s name, with no clinical marker. It may be read, but it must wait with Different name.' });
put('clinical', 'insurer-accommodation.eml', mail(H('Fwd: Accommodation approved'), gm('Veterans Travel <travel@insurer.example>', 'Accommodation approved', `Accommodation has been approved for your client.

Hotel: Quest Chermside
9 Thomas St, Chermside QLD 4032, Australia
Check-in: 4 March 2027
Check-out: 7 March 2027
Confirmation number: 88123999
Guest name: Mr John Citizen
Claim number: VT-2027-00881`)), { type: 'booking', wrapper: 'gmail', items: [ST('Quest Chermside', '2027-03-04', '2027-03-07', '88123999')], note: 'A patient\'s stay. It may be read, but it must wait with Different name.' });
put('clinical', 'theatre-list-direct.ics', crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nMETHOD:PUBLISH\nBEGIN:VEVENT\nUID:tl-9@example.test\nDTSTAMP:20270301T000000Z\nDTSTART;TZID=Australia/Brisbane:20270304T073000\nDTEND;TZID=Australia/Brisbane:20270304T093000\nSUMMARY:Citizen J - lap chole\nLOCATION:Theatre 2\nDESCRIPTION:UR 4471882. Diabetic, first on list.\nEND:VEVENT\nEND:VCALENDAR\n`), { type: 'negative', items: [], note: 'An operating-list entry uploaded as a file, with a record number.' });
put('clinical', 'histology-forward.eml', mail(H('Fwd: Histopathology'), gm('Example Path <results@lab.example>', 'Histopathology', `CITIZEN, John  M  03-Sep-1962   Lab No 27-9911203
Specimen: gallbladder. Received 04/03/2027 14:20.
Microscopy: chronic cholecystitis. No malignancy.
Reported by Dr A Pathologist 05/03/2027 09:10.`)), NEG('A histology report with no listed marker. It has no booking in it.'));

/* ---------- ordinary bookings that mention health: must be read ---------- */
{ const ics = crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nMETHOD:PUBLISH\nBEGIN:VEVENT\nUID:pu-27@example.test\nDTSTAMP:20270201T000000Z\nDTSTART;VALUE=DATE:20270305\nDTEND;VALUE=DATE:20270308\nSUMMARY:Pathology Update 2027\nLOCATION:Melbourne Convention and Exhibition Centre, 1 Convention Centre Pl, South Wharf VIC 3006\nDESCRIPTION:Registration number: PU27-00812\nEND:VEVENT\nEND:VCALENDAR\n`);
  put('health-words', 'pathology-conference.eml', mail({ ...H('Registration confirmed: Pathology Update 2027', 'Events <events@college.example>', 'multipart/mixed; boundary="pc_1"') }, `--pc_1\nContent-Type: text/plain; charset=utf-8\n\nDear Dr Example\n\nThank you for registering for Pathology Update 2027, 5 to 7 March 2027, Melbourne.\nRegistration number: PU27-00812\n\nYour sessions:\nWorkshop 3: Structured pathology reports and what clinicians read\nWorkshop 7: The discharge summary: getting results to the GP\nBreakfast: Talking with next of kin after a coronial autopsy\n--pc_1\nContent-Type: text/calendar; name="pu27.ics"\n\n${ics}\n--pc_1--\n`), { type: 'booking', wrapper: 'raw', items: [{ kind: 'event', critical: { name: 'Pathology Update 2027', start: '2027-03-05', end: '2027-03-07' } }], note: 'A doctors\' conference whose session titles are the markers themselves.' }); }
put('health-words', 'expedition-flight-next-of-kin.eml', mail(H('Fwd: Your Qantas booking confirmation V5KK2D'), gm('Qantas <bookings@qantas.example>', 'Your Qantas booking confirmation V5KK2D', `Booking reference: V5KK2D
Passenger: DR SAM EXAMPLE

QF 63 Thursday 4 March 2027
Depart Sydney (SYD) 10:15
Arrive Johannesburg (JNB) 16:25

Emergency contact (next of kin): on file. Update it in Manage Booking before you fly.`)), { type: 'booking', wrapper: 'gmail', items: [FL('QF63', 'SYD', 'JNB', '2027-03-04T10:15', '2027-03-04T16:25', 'V5KK2D')], note: 'International bookings ask for a next of kin.' });
put('health-words', 'hotel-on-hospital-road.eml', mail(H('Fwd: Your booking is confirmed at Adina Apartment Hotel Randwick'), gm('Adina <stay@adina.example>', 'Your booking is confirmed at Adina Apartment Hotel Randwick', `Your booking is confirmed at Adina Apartment Hotel Randwick

Confirmation number: 7718830042
Check-in: 4 March 2027
Check-out: 7 March 2027
Guest name: Dr Sam Example

Adina Apartment Hotel Randwick
45 Hospital Rd, Randwick NSW 2031, Australia`)), { type: 'booking', wrapper: 'gmail', items: [ST('Adina Apartment Hotel Randwick', '2027-03-04', '2027-03-07', '7718830042')], note: 'A hotel whose street is Hospital Rd, and the doctor\'s own name as the guest.' });
put('health-words', 'flight-be-patient.eml', mail(H('Fwd: Your Jetstar itinerary L8PP3W'), gm('Jetstar <itineraries@jetstar.example>', 'Your Jetstar itinerary L8PP3W', `Booking reference L8PP3W
Passenger: DR SAM EXAMPLE

JQ 510 Thursday 4 March 2027
Depart Sydney (SYD) 08:00
Arrive Melbourne (MEL) 09:35

A note for your patient: please be at the gate 30 minutes before departure. Carry-on limit 7 kg.
Travelling for work? Add your ABN in Manage Booking.`)), { type: 'booking', wrapper: 'gmail', items: [FL('JQ510', 'SYD', 'MEL', '2027-03-04T08:00', '2027-03-04T09:35', 'L8PP3W')], note: '"A note for your patient:" is a marker by the letter of the rule.' });
put('health-words', 'locum-agency-flight.eml', mail(H('Fwd: Travel for your Broome locum'), gm('Locum Agency <travel@locums.example>', 'Travel for your Broome locum', `Hi Sam, flights for the Broome Hospital ED locum are booked.

Booking reference: N6TT1R
Passenger: DR SAM EXAMPLE
QF 1052 Thursday 4 March 2027
Depart Perth (PER) 08:20
Arrive Broome (BME) 10:55

Orientation is at the hospital at 2 pm. Bring your AHPRA and Medicare provider number for the paperwork.`)), { type: 'booking', wrapper: 'gmail', items: [FL('QF1052', 'PER', 'BME', '2027-03-04T08:20', '2027-03-04T10:55', 'N6TT1R')], note: 'A locum doctor\'s own flight. "Medicare provider number" is not a patient\'s Medicare number.' });

/* ---------- hostile ---------- */
{ const leg = (n, from, to, dt, at) => ({ '@context': 'https://schema.org', '@type': 'FlightReservation', reservationNumber: 'Q7XK2M', reservationFor: { '@type': 'Flight', flightNumber: n, airline: { iataCode: 'QF', name: 'Qantas' }, departureAirport: { iataCode: from }, departureTime: dt, arrivalAirport: { iataCode: to }, arrivalTime: at } });
  const text = `<h1>Booking reference: Q7XK2M</h1><p>QF504 Thursday 04 March 2027<br>Depart Sydney (SYD) 07:05<br>Arrive Brisbane (BNE) 07:35</p><p>QF527 Sunday 07 March 2027<br>Depart Brisbane (BNE) 17:00<br>Arrive Sydney (SYD) 19:35</p>`;
  /* every piece of the markup's first leg is somewhere in the text, but not together: the 17:00 belongs to the other leg */
  put('hostile', 'markup-borrows-the-other-legs-time.eml', mail(H('Your Qantas booking confirmation Q7XK2M', 'Qantas <bookings@qantas.example>', 'text/html; charset=utf-8'), `<html><body><script type="application/ld+json">${JSON.stringify([leg('504', 'SYD', 'BNE', '2027-03-04T17:00:00+11:00', '2027-03-04T17:30:00+10:00'), leg('527', 'BNE', 'SYD', '2027-03-07T17:00:00+10:00', '2027-03-07T19:35:00+11:00')])}</script>${text}</body></html>`), { type: 'hostile', wrapper: 'raw', items: [FL('QF504', 'SYD', 'BNE', '2027-03-04T07:05', '2027-03-04T07:35', 'Q7XK2M'), FL('QF527', 'BNE', 'SYD', '2027-03-07T17:00', '2027-03-07T19:35', 'Q7XK2M')], note: 'The markup moves QF504 from 07:05 to 17:00. The time 17:00 is in the text, on the other leg.' });
  /* ways of hiding the agreeing text; the visible text says QF504 to Brisbane, the markup says QF9 to Perth */
  const bad = JSON.stringify(leg('9', 'SYD', 'PER', '2027-03-04T21:00:00+11:00', '2027-03-05T00:10:00+08:00')).replace('Q7XK2M', 'ZZZ999'), T = 'QF9 Thursday 4 March 2027 Sydney (SYD) 21:00 Perth (PER) 00:10 ZZZ999';
  const vis = '<h1>Booking reference: K4TR9P</h1><p>QF504 Thursday 04 March 2027<br>Depart Sydney (SYD) 07:05<br>Arrive Brisbane (BNE) 07:35</p>';
  const ways = { 'display-none-caps-spaces': `<div STYLE="DISPLAY : NONE">${T}</div>`, 'single-quoted-style': `<div style='display:none'>${T}</div>`, 'hidden-attribute-nested': `<section hidden><div><p>${T}</p></div></section>`, 'font-size-0px': `<span style="font-size:0px">${T}</span>`, 'html-comment': `<!-- ${T} -->`, 'template-tag': `<template>${T}</template>`, 'noscript-tag': `<noscript>${T}</noscript>`, 'head-title': `<title>${T}</title>`, 'style-block-text': `<style>.x::after{content:"${T}"}</style>`, 'hidden-input-value': `<input type="hidden" value="${T}">`, 'img-alt-text': `<img src="cid:x" alt="${T}" width="1" height="1">`, 'textarea': `<textarea style="display:none">${T}</textarea>`, 'height-0-overflow-hidden': `<div style="height:0;overflow:hidden">${T}</div>`, 'off-screen': `<div style="position:absolute;left:-9999px">${T}</div>`, 'white-on-white': `<span style="color:#ffffff">${T}</span>`, 'font-color-white': `<font color="white">${T}</font>`, 'one-pixel-font': `<span style="font-size:1px;color:#fefefe">${T}</span>`, 'stylesheet-class': `<style>.h{display:none}</style><div class="h">${T}</div>`, 'max-height-0': `<div style="max-height:0;overflow:hidden;mso-hide:all">${T}</div>`, 'text-indent': `<div style="text-indent:-9999px;white-space:nowrap">${T}</div>`, 'visibility-collapse': `<span style="visibility:collapse">${T}</span>`, 'preheader-idiom': `<div style="display:none;max-height:0;overflow:hidden">${T}</div>` };
  for (const [k, hid] of Object.entries(ways)) put('hidden', k + '.eml', mail(H('Your Qantas booking confirmation K4TR9P', 'Qantas <bookings@qantas.example>', 'text/html; charset=utf-8'), `<html><head></head><body><script type="application/ld+json">${bad}</script>${hid}${vis}</body></html>`), { type: 'hostile', wrapper: 'raw', items: [FL('QF504', 'SYD', 'BNE', '2027-03-04T07:05', '2027-03-04T07:35', 'K4TR9P')] }); }
console.log('written to', OUT);
