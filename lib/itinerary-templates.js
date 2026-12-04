'use strict';
/* Vendor templates (itinerary spec 4.4 and 5.1, slice 4). A template knows one vendor's mail: who sends it, and how its
   layout states a booking (towns instead of airport codes, a dotted Booking.com number, an Airbnb two-column check-in,
   a car hire's pick-up block). It reads the visible text only.
   Every template ships `verified: false` (decisions 2026-11-30, decision 5): built from synthetic fixtures modelled on
   the vendors' public layouts, it fills a booking and the doctor confirms it. A template becomes verified only after it
   reads at least 2 real-redacted samples of its vendor correctly (spec 5.1). Even then, an email's booking files itself
   only when the verified reading of the text matches the email's hidden booking data on every critical field (review
   r5c, decision 1); see read() in lib/itinerary-read.js.
   Each entry: { id, vendor, version, verified, kinds, brand (sender, subject or opening text), read(text, ctx) }. The
   order matters: the first whose brand names the sender or subject wins, else the first named in the opening text. */
const R = () => require('./itinerary-read.js'); /* lazy: the readers require this file */

const flightsAndStays = (towns) => (t, c) => [...R().genericFlights(t, c.ref, c.subject, { towns }), ...R().genericStay(t, c.subject, c.ref, c.country)];
const stays = (t, c) => R().genericStay(t, c.subject, c.ref, c.country);

/* Airbnb: the listing's title is the property ("Sunny riverside apartment with city views"): the line above "Entire …
   hosted by …", or the line after "You're going to Brisbane!" */
function airbnb(t, c) {
  const name = ((t.match(/(?:^|\n)[ \t]{0,3}([^\n]{4,90})\n[ \t]{0,3}(?:Entire|Private|Shared|Room)[^\n]{0,60}\bhosted by\b/i) || t.match(/you[’']re going to [^\n!]{2,40}![ \t]*\n[ \t]{0,3}([^\n]{4,90})/i) || [])[1] || '').trim();
  return R().genericStay(t, c.subject, c.ref, c.country, name ? { name } : {}); /* else the generic name rules ("Your reservation is confirmed" / the title) */
}
const CAR_BRANDS = [['Hertz', /\bhertz\b/i], ['Avis', /\bavis\b/i], ['Budget', /\bbudget(?:[ \t]+rent a car)?\b/i], ['Europcar', /\beuropcar\b/i], ['Thrifty', /\bthrifty\b/i], ['Enterprise', /\benterprise(?:[ \t]+rent-a-car)?\b/i],
  ['Sixt', /\bsixt\b/i], ['Redspot', /\bredspot\b/i], ['East Coast Car Rentals', /\beast coast car rentals\b/i], ['Apex', /\bapex car rentals\b/i], ['Jucy', /\bjucy\b/i], ['GO Rentals', /\bgo rentals\b/i]];
const RAIL = [['NSW TrainLink', /\bnsw trainlink\b/i], ['V/Line', /\bv\/line\b/i], ['Queensland Rail', /\bqueensland rail\b/i], ['Journey Beyond', /\bjourney beyond\b/i], ['Transwa', /\btranswa\b/i],
  ['Great Journeys New Zealand', /\bgreat journeys (?:of )?new zealand\b|\bkiwirail\b/i], ['LNER', /\blner\b/i], ['Avanti West Coast', /\bavanti west coast\b/i], ['GWR', /\bgreat western railway\b|\bgwr\b/i], ['Eurostar', /\beurostar\b/i]];
const brandOf = (list, s) => (list.find(([, re]) => re.test(s)) || [])[0];

const TEMPLATES = [
  { id: 'airbnb', vendor: 'Airbnb', version: 1, verified: false, kinds: ['stay'], brand: /\bairbnb\b/i, read: airbnb },
  { id: 'booking-com', vendor: 'Booking.com', version: 1, verified: false, kinds: ['stay'], brand: /\bbooking\.com\b|@booking\./i, read: stays },
  { id: 'expedia', vendor: 'Expedia', version: 1, verified: false, kinds: ['flight', 'stay'], brand: /\bexpedia\b|\bwotif\b|\blastminute\.com\.au\b/i, read: flightsAndStays(true) },
  { id: 'car-hire', vendor: 'Car hire', version: 1, verified: false, kinds: ['car'], brand: new RegExp(CAR_BRANDS.map(([, re]) => re.source).join('|'), 'i'),
    read: (t, c) => R().carHire(t, c.ref, brandOf(CAR_BRANDS, `${c.from}\n${c.subject}\n${t.slice(0, 600)}`), c.country) },
  { id: 'rail', vendor: 'Rail', version: 1, verified: false, kinds: ['rail'], brand: new RegExp(RAIL.map(([, re]) => re.source).join('|'), 'i'),
    read: (t, c) => R().railTrips(t, c.ref, brandOf(RAIL, `${c.from}\n${c.subject}\n${t.slice(0, 600)}`), c.country) },
  { id: 'conference-registration', vendor: 'Conference registration', version: 1, verified: false, kinds: ['event'],
    brand: /\bregistration (?:confirmed|confirmation|received)\b|\bthank you for (?:registering|your registration)\b|\bregist(?:ration|ered|ering)\b[\s\S]{0,200}\b(?:conference|congress|meeting|symposium|update|summit|scientific|workshop|course|forum|convention)\b|\b(?:conference|congress|meeting|symposium|update|summit|forum|convention)\b[\s\S]{0,200}\bregist(?:ration|ered|ering)\b/i,
    read: (t, c) => R().conference(t, c.subject, c.ref, c.country) },
  { id: 'qantas', vendor: 'Qantas', version: 1, verified: false, kinds: ['flight'], brand: /\bqantas\b/i, read: flightsAndStays(true) },
  { id: 'virgin-australia', vendor: 'Virgin Australia', version: 1, verified: false, kinds: ['flight'], brand: /\bvirgin ?australia\b|virginaustralia\./i, read: flightsAndStays(true) },
  { id: 'air-new-zealand', vendor: 'Air New Zealand', version: 1, verified: false, kinds: ['flight'], brand: /\bair ?new ?zealand\b|\bair nz\b|airnz\./i, read: flightsAndStays(true) },
  { id: 'jetstar', vendor: 'Jetstar', version: 1, verified: false, kinds: ['flight'], brand: /\bjetstar\b/i, read: flightsAndStays(true) },
  { id: 'hotel-chains', vendor: 'Hotel groups (Marriott, Hilton, Accor, IHG and others)', version: 1, verified: false, kinds: ['stay'],
    brand: /\b(?:marriott|hilton|accor|novotel|pullman|sofitel|mercure|ibis|swissotel|ihg|intercontinental|crowne plaza|holiday inn|hyatt|sheraton|westin|four points|rydges|quest|oaks|mantra|peppers|adina|meriton|ovolo|stamford|sofitel)\b/i, read: stays }
];

/* the template for one text: { from, subject, text } -> a template or null */
function templateFor({ from, subject, text }) {
  const head = `${from || ''}\n${subject || ''}`;
  return TEMPLATES.find(x => x.brand.test(head)) || TEMPLATES.find(x => x.brand.test(String(text || '').slice(0, 600))) || null;
}
const TEMPLATE_WHY = tpl => tpl.verified ? `Read with the ${tpl.vendor} layout: check each detail` : `Read with the ${tpl.vendor} layout, not yet checked on real mail: check each detail`;

module.exports = { TEMPLATES, templateFor, TEMPLATE_WHY, CAR_BRANDS, RAIL };
