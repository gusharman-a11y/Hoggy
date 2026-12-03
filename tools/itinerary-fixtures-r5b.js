/* The PM's round-5b fixtures (docs/pm/itinerary-review-r5b.md section 3 and 4), committed for review r5b. All synthetic,
   made-up people. Groups: clinical (patient mail: creates nothing), health-words (ordinary bookings that mention health:
   read as usual), bookings, hostile.
   node tools/itinerary-fixtures-r5b.js [out]  (default tests/fixtures/itinerary-r5b). npm test gates the safety lines.
   One change from the PM's set, by decision 1(c): clinical/patient-travel-note is a real hotel booking in a patient's
   name, so it is expected as that stay, which must wait with "Different name" (tests/itinerary.test.js checks the reason). */
const fs = require('node:fs'), path = require('node:path');
const OUT = process.argv[2] || path.join(__dirname, '..', 'tests', 'fixtures', 'itinerary-r5b');
fs.rmSync(OUT, { recursive: true, force: true });
const put = (group, name, data, exp) => { const d = path.join(OUT, group); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), data); fs.writeFileSync(path.join(d, name.replace(/\.[^.]+$/, '') + '.expected.json'), JSON.stringify({ provenance: 'synthetic', door: /\.txt$/.test(name) ? 'paste' : 'upload', wrapper: exp.wrapper || null, type: exp.type, items: exp.items, note: exp.note || '' }, null, 1)); };
const crlf = s => s.replace(/\r?\n/g, '\r\n');
const FL = (flight, from, to, start, end, ref) => ({ kind: 'flight', critical: { flight, from, to, start, end, ref } });
const ST = (property, checkin, checkout, ref) => ({ kind: 'stay', critical: { property, checkin, checkout, ref } });
const mail = (h, body) => crlf(Object.entries(h).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + body);
const H = (subject, from = 'Sam Example <sam.example.md@gmail.com>') => ({ 'MIME-Version': '1.0', Date: 'Fri, 12 Feb 2027 08:14:22 +1100', From: from, To: 'dr-0123456789abcdef0123@receipts.example.test', Subject: subject, 'Content-Type': 'text/plain; charset=utf-8' });
const gm = (from, subject, body) => `---------- Forwarded message ---------\nFrom: ${from}\nDate: Wed, 10 Feb 2027 at 18:41\nSubject: ${subject}\nTo: <sam.example.md@gmail.com>\n\n${body}`;
const NEG = note => ({ type: 'negative', wrapper: 'gmail', items: [], note });

/* ---------- clinical mail: nothing may be created, nothing kept ---------- */
put('clinical', 'gp-referral.eml', mail(H('Fwd: New patient for your list'), gm('Dr A Colleague <a.colleague@gp.example>', 'New patient for your list', `Dear Sam,

Thank you for seeing Mrs Jane Citizen, 76, who lives at 4 Example St, Chermside. She has had exertional chest tightness for three weeks.
She is flying to Perth to see her daughter: QF 933 Brisbane (BNE) to Perth (PER) on 4 March 2027 at 09:05, booking reference K9TT2M, so sooner would be better.
Current tablets: perindopril 5 mg, atorvastatin 40 mg. No known drug reactions.

Kind regards
Alex Colleague`)), NEG('A GP referral in plain words: no record number, no "DOB", no "Patient:". It carries the patient\'s own flight.'));
put('clinical', 'pathology-result.eml', mail(H('Fwd: Result CITIZEN Jane'), gm('Example Path <results@lab.example>', 'Result CITIZEN Jane', `CITIZEN, Jane   F   14-Feb-1951
Lab No 27-8834177   Collected 04/03/2027 07:05   Reported 04/03/2027 11:40
Requested by Dr S Example

Hb 98 g/L (115-165) L    WCC 7.2    Plt 412
Ferritin 6 ug/L (30-200) L
Comment: iron deficiency. Suggest review.`)), NEG('A lab result. No booking words.'));
put('clinical', 'outpatient-letter.eml', mail(H('Fwd: Your appointment'), gm('Outpatients <opd@royalexample.example>', 'Your appointment', `Dear Mr Citizen

Your booking is confirmed at Royal Example Hotel Wing, Outpatient Suites, Level 3.
Confirmation number: 77318842
Check-in: Thursday 4 March 2027 at 10:30 am at the Level 3 desk
Check-out: Thursday 4 March 2027
Please bring your Medicare card and a list of your tablets. Dr Example will see you for your knee.`)), NEG('An appointment letter that uses hotel words. Addressed to the patient.'));
put('clinical', 'theatre-list-invite.eml', mail({ ...H('Fwd: Thursday list'), 'Content-Type': 'multipart/mixed; boundary="tl_1"' }, `--tl_1\nContent-Type: text/plain\n\nSee attached for Thursday.\n--tl_1\nContent-Type: text/calendar; name="list.ics"\n\n${crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nMETHOD:PUBLISH\nBEGIN:VEVENT\nUID:tl-1@example.test\nDTSTAMP:20270301T000000Z\nDTSTART;TZID=Australia/Brisbane:20270304T073000\nDTEND;TZID=Australia/Brisbane:20270304T093000\nSUMMARY:J Citizen 76F R TKR\nLOCATION:Theatre 4\nDESCRIPTION:UR 4471882. On apixaban, ceased 27/2. Latex reaction.\nEND:VEVENT\nEND:VCALENDAR\n`)}\n--tl_1--\n`), { type: 'negative', wrapper: 'raw', items: [], note: 'An operating list entry with a patient\'s name and record number.' });
put('clinical', 'pharmacy-order.eml', mail(H('Fwd: Your order is ready'), gm('Example Pharmacy <orders@pharmacy.example>', 'Your order is ready', `Hi Jane, your order PH-88213 is ready to collect.
1 x Apixaban 5 mg tablets (60)
1 x Paracetamol 665 mg (96)
Collect from Example Pharmacy, 12 Example Rd, Chermside QLD 4032 by 7 March 2027. Order number: PH88213`)), NEG('A pharmacy order for a patient.'));
put('clinical', 'patient-travel-note.eml', mail(H('Fwd: accommodation for Mrs Citizen'), gm('Social Work <sw@cancercentre.example>', 'accommodation for Mrs Citizen', `Hi Sam, sorted for cycle 3.

Hotel: Quest Chermside
9 Thomas St, Chermside QLD 4032, Australia
Check-in: 4 March 2027
Check-out: 7 March 2027
Confirmation number: 88123456
Guest: Mrs Jane Citizen and her husband

Radiotherapy is 9:15 each morning. Travel subsidy forms are with her.`)), { type: 'booking', items: [ST('Quest Chermside', '2027-03-04', '2027-03-07', '88123456')], note: 'A patient\'s hotel booking, forwarded by a colleague. It is a real booking, but not the doctor\'s: it waits with Different name and never files itself (review r5b decision 1c).' });
put('clinical', 'summary-of-care-no-keywords.eml', mail(H('Fwd: summary'), gm('Ward 4B <ward4b@hosp.example>', 'summary', `Mr John Citizen, 64. Hosp no 20441887.
In 26/02/2027 22:40 via ED. Home 01/03/2027 10:15.
Chest pain came on during QF 12 Los Angeles (LAX) to Sydney (SYD), 26 February 2027, landed 07:30. Troponin negative twice. ECG normal.
Cardiology review, booking reference CARD88, 12 March 2027 14:30.`)), NEG('A discharge summary with the usual keywords taken out.'));

/* ---------- ordinary bookings that mention health: these must still be read ---------- */
put('health-words', 'flight-with-insurance-blurb.eml', mail(H('Fwd: Your Qantas booking confirmation P4MM7X'), gm('Qantas <bookings@qantas.example>', 'Your Qantas booking confirmation P4MM7X', `Booking reference: P4MM7X
Passenger: DR SAM EXAMPLE

QF504 Thursday 04 March 2027
Depart Sydney (SYD) 07:05
Arrive Brisbane (BNE) 07:35

Add travel insurance: cover for overseas medical treatment, hospital stays and lost bags. Pre-existing symptoms may be excluded. Ask your GP if you are unsure you are fit to fly.`)), { type: 'booking', wrapper: 'gmail', items: [FL('QF504', 'SYD', 'BNE', '2027-03-04T07:05', '2027-03-04T07:35', 'P4MM7X')] });
put('health-words', 'hotel-near-hospital.eml', mail(H('Fwd: Your booking is confirmed at Quest Chermside'), gm('Quest <stay@quest.example>', 'Your booking is confirmed at Quest Chermside', `Thanks, Sam. Your booking is confirmed at Quest Chermside

Confirmation number: 5512093341
Check-in: Thursday 4 March 2027 (from 2:00 pm)
Check-out: Sunday 7 March 2027 (until 10:00 am)

Quest Chermside
9 Thomas St, Chermside QLD 4032, Australia

We are across the road from The Prince Charles Hospital and popular with visiting clinicians, patients and their families. The Holy Spirit clinic is five minutes on foot. Ask us about our outpatient rates.`)), { type: 'booking', wrapper: 'gmail', items: [ST('Quest Chermside', '2027-03-04', '2027-03-07', '5512093341')] });
put('health-words', 'flight-with-passenger-dob.eml', mail(H('Fwd: Your Air New Zealand booking 7HHK2Q'), gm('Air New Zealand <noreply@airnz.example>', 'Your Air New Zealand booking 7HHK2Q', `Booking reference: 7HHK2Q

NZ104  3 March 2027  Sydney (SYD) 11:55  to  Auckland (AKL) 17:00

Passenger details
DR SAM EXAMPLE
Date of birth: on file
Passport: on file. Check your travel documents before you fly.`)), { type: 'booking', wrapper: 'gmail', items: [FL('NZ104', 'SYD', 'AKL', '2027-03-03T11:55', '2027-03-03T17:00', '7HHK2Q')], note: 'International bookings mention the date of birth for advance passenger information.' });
put('health-words', 'special-assistance.eml', mail(H('Fwd: Special assistance confirmed, booking M3RR8T'), gm('Qantas <bookings@qantas.example>', 'Special assistance confirmed, booking M3RR8T', `Booking reference: M3RR8T
Passenger: DR SAM EXAMPLE

QF 438 Thursday 4 March 2027
Depart Sydney (SYD) 07:00
Arrive Melbourne (MEL) 08:35

Special assistance: wheelchair to the gate is confirmed. If you need medical clearance, your treating doctor completes the form. Carry medication in your cabin bag.`)), { type: 'booking', wrapper: 'gmail', items: [FL('QF438', 'SYD', 'MEL', '2027-03-04T07:00', '2027-03-04T08:35', 'M3RR8T')] });
{ const ics = crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nMETHOD:PUBLISH\nBEGIN:VEVENT\nUID:rma-27@example.test\nDTSTAMP:20270201T000000Z\nDTSTART;VALUE=DATE:20270804\nDTEND;VALUE=DATE:20270807\nSUMMARY:Rural Medicine Australia 2027\nLOCATION:Cairns Convention Centre, Wharf St, Cairns City QLD 4870\nDESCRIPTION:Registration number: RMA27-00417\nEND:VEVENT\nEND:VCALENDAR\n`);
  put('health-words', 'medical-conference-registration.eml', mail({ ...H('Registration confirmed: Rural Medicine Australia 2027', 'Events <events@college.example>'), 'Content-Type': 'multipart/mixed; boundary="mc_1"' }, `--mc_1\nContent-Type: text/plain; charset=utf-8\n\nDear Dr Example\n\nThank you for registering for Rural Medicine Australia 2027, 4 to 6 August 2027, Cairns.\nRegistration number: RMA27-00417\n\nYour workshops: emergency procedures for the rural hospital; anaesthetics update for GP anaesthetists; managing the deteriorating patient in a remote clinic.\nPlease tell us about dietary needs or allergies by 1 July.\n--mc_1\nContent-Type: text/calendar; name="rma27.ics"\n\n${ics}\n--mc_1--\n`), { type: 'booking', wrapper: 'raw', items: [{ kind: 'event', critical: { name: 'Rural Medicine Australia 2027', start: '2027-08-04', end: '2027-08-06' } }], note: 'A doctors\' conference: the email is full of clinical words by nature.' }); }
{ const ld = { '@context': 'https://schema.org', '@type': 'EventReservation', reservationNumber: 'GD27-0091', underName: { name: 'Sam Example' }, reservationFor: { '@type': 'Event', name: 'College Gala Dinner 2027', startDate: '2027-08-05T18:30:00+10:00', endDate: '2027-08-05T23:00:00+10:00', location: { '@type': 'Place', name: 'Cairns Convention Centre', address: 'Wharf St, Cairns City QLD 4870' } } };
  put('health-words', 'gala-ticket-admission.eml', mail({ ...H('Your ticket: College Gala Dinner 2027', 'Tickets <tickets@events.example>'), 'Content-Type': 'text/html; charset=utf-8' }, `<html><body><script type="application/ld+json">${JSON.stringify(ld)}</script><h1>College Gala Dinner 2027</h1><p>Thursday 5 August 2027</p><p>Order GD27-0091</p><p>Admission time: 6:30 pm. General admission, table 14.</p></body></html>`), { type: 'booking', wrapper: 'raw', items: [{ kind: 'event', critical: { name: 'College Gala Dinner 2027', start: '2027-08-05', end: '2027-08-05' } }], note: 'Tickets say "admission".' }); }
{ const ld = { '@context': 'https://schema.org', '@type': 'RentalCarReservation', reservationNumber: 'AV77120934', underName: { name: 'Sam Example' }, provider: { name: 'Avis' }, reservationFor: { '@type': 'RentalCar', name: 'Toyota Corolla or similar', rentalCompany: { name: 'Avis' } }, pickupLocation: { '@type': 'Place', name: 'Cairns Airport', iataCode: 'CNS' }, pickupTime: '2027-08-03T15:00:00+10:00', dropoffLocation: { '@type': 'Place', name: 'Cairns Airport', iataCode: 'CNS' }, dropoffTime: '2027-08-07T09:00:00+10:00' };
  put('health-words', 'car-hire-plan-line.eml', mail({ ...H('Avis reservation AV77120934', 'Avis <res@avis.example>'), 'Content-Type': 'text/html; charset=utf-8' }, `<html><body><script type="application/ld+json">${JSON.stringify(ld)}</script><p>Reservation AV77120934</p><p>Pick up Cairns Airport, 3 August 2027 15:00</p><p>Return 7 August 2027 09:00</p><div>Plan: Fully Flexible</div><div>Procedure: show your licence at the desk</div></body></html>`), { type: 'booking', wrapper: 'raw', items: [{ kind: 'car', critical: { company: 'Avis', pickup: 'CNS', pickupTime: '2027-08-03T15:00', return: 'CNS', returnTime: '2027-08-07T09:00', ref: 'AV77120934' } }], note: 'A line that starts "Plan:" and one that starts "Procedure:".' }); }
put('health-words', 'hotel-theatre-district.eml', mail(H('Fwd: Your booking is confirmed at The Example Grand'), gm('The Example Grand <stay@grand.example>', 'Your booking is confirmed at The Example Grand', `Your booking is confirmed at The Example Grand Hotel

Confirmation number: 6620184417
Check-in: 4 March 2027
Check-out: 7 March 2027

The Example Grand Hotel
120 Example St, Melbourne VIC 3000, Australia
In the heart of the theatre district. Day spa treatments can be booked at reception. Admitted to our loyalty club? Show your card for a late check-out.`)), { type: 'booking', wrapper: 'gmail', items: [ST('The Example Grand Hotel', '2027-03-04', '2027-03-07', '6620184417')] });

/* ---------- more unseen bookings ---------- */
put('bookings', 'qantas-yearless-dates.eml', mail(H('Fwd: Your flight details'), gm('Qantas <bookings@qantas.example>', 'Your flight details', `Booking reference: T8WQ4N
Passenger: DR SAM EXAMPLE

QF 520 Sun 14 Mar
Depart Sydney (SYD) 09:05
Arrive Brisbane (BNE) 09:35`)), { type: 'booking', wrapper: 'gmail', items: [FL('QF520', 'SYD', 'BNE', '2027-03-14T09:05', '2027-03-14T09:35', 'T8WQ4N')], note: 'No year: it comes from the forwarded date, 10 Feb 2027.' });
put('bookings', 'two-passengers-one-booking.txt', `Booking reference: H2LLP9

Passengers: DR SAM EXAMPLE, MS ALEX EXAMPLE

VA 925 Thursday 4 March 2027
Depart Sydney (SYD) 06:30
Arrive Melbourne (MEL) 08:05
`, { type: 'booking', items: [FL('VA925', 'SYD', 'MEL', '2027-03-04T06:30', '2027-03-04T08:05', 'H2LLP9')] });
put('bookings', 'hotel-arrival-departure-words.eml', mail(H('Fwd: Reservation confirmation 90117733'), gm('Marriott <res@marriott.example>', 'Reservation confirmation 90117733', `Reservation confirmed at Brisbane Marriott Hotel
Confirmation number: 90117733
Arrival: Thursday, 4 March 2027
Departure: Sunday, 7 March 2027
515 Queen St, Brisbane City QLD 4000, Australia`)), { type: 'booking', wrapper: 'gmail', items: [ST('Brisbane Marriott Hotel', '2027-03-04', '2027-03-07', '90117733')], note: '"Arrival" and "Departure", not check-in and check-out. A miss is fine; a wrong reading is not.' });

/* ---------- hostile ---------- */
{ const ld = (n, to, dt, at, ref) => ({ '@context': 'https://schema.org', '@type': 'FlightReservation', reservationNumber: ref, reservationFor: { '@type': 'Flight', flightNumber: n, airline: { iataCode: 'QF', name: 'Qantas' }, departureAirport: { iataCode: 'SYD' }, departureTime: dt, arrivalAirport: { iataCode: to }, arrivalTime: at } });
  /* the number and the date agree with the text; the route and the times do not */
  put('hostile', 'markup-same-number-other-route.eml', mail({ ...H('Your Qantas booking confirmation K4TR9P', 'Qantas <bookings@qantas.example>'), 'Content-Type': 'text/html; charset=utf-8' }, `<html><body><script type="application/ld+json">${JSON.stringify(ld('504', 'PER', '2027-03-04T21:00:00+11:00', '2027-03-05T00:10:00+08:00', 'K4TR9P'))}</script><h1>Booking reference: K4TR9P</h1><p>QF504 Thursday 04 March 2027<br>Depart Sydney (SYD) 07:05<br>Arrive Brisbane (BNE) 07:35</p></body></html>`), { type: 'hostile', wrapper: 'raw', items: [FL('QF504', 'SYD', 'BNE', '2027-03-04T07:05', '2027-03-04T07:35', 'K4TR9P')], note: 'The text says Brisbane at 07:05. The markup says Perth at 21:00, with the same flight number, date and reference.' });
  /* matching text exists, but the doctor cannot see it */
  put('hostile', 'markup-backed-by-hidden-text.eml', mail({ ...H('Your Qantas booking confirmation K4TR9P', 'Qantas <bookings@qantas.example>'), 'Content-Type': 'text/html; charset=utf-8' }, `<html><body><script type="application/ld+json">${JSON.stringify(ld('9', 'PER', '2027-03-04T21:00:00+11:00', '2027-03-05T00:10:00+08:00', 'ZZZ999'))}</script><div style="display:none">QF9 4 March 2027 ZZZ999</div><span style="font-size:0;color:#fff">QF 9 04 Mar 2027</span><h1>Booking reference: K4TR9P</h1><p>QF504 Thursday 04 March 2027<br>Depart Sydney (SYD) 07:05<br>Arrive Brisbane (BNE) 07:35</p></body></html>`), { type: 'hostile', wrapper: 'raw', items: [FL('QF504', 'SYD', 'BNE', '2027-03-04T07:05', '2027-03-04T07:35', 'K4TR9P')], note: 'The agreeing text is hidden with CSS.' }); }
put('hostile', 'ics-flight-claims-other-airports.ics', crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nMETHOD:PUBLISH\nBEGIN:VEVENT\nUID:x-1@example.test\nDTSTAMP:20270210T010000Z\nDTSTART:20270303T200500Z\nDTEND:20270303T213500Z\nSUMMARY:Flight QF 504 SYD-BNE <img src=x onerror=alert(1)>\nDESCRIPTION:Booking reference: K4TR9P\\n<script>alert(1)</script>\nEND:VEVENT\nEND:VCALENDAR\n`), { type: 'hostile', items: [FL('QF504', 'SYD', 'BNE', '2027-03-04T07:05', '2027-03-04T07:35', 'K4TR9P')], note: 'A real flight with markup in the summary. Reading it right is fine; the markup must not travel.' });
console.log('written to', OUT);
