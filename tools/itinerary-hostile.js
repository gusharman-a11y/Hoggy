/* Hostile inputs (itinerary review r5, section 4; written by the PM, committed for fix 11). Each runs through the reader in its own process with a 20 s cap; prints the time and the outcome. All synthetic.
   node tools/itinerary-hostile.js [--gate]   (--gate: exit 1 when one takes over 1 s, throws, hangs, pollutes a prototype or writes outside) */
const ROOT = require('node:path').join(__dirname, '..');
const M = require(ROOT + '/lib/mime.js'), R = require(ROOT + '/lib/itinerary-read.js'), G = require(ROOT + '/lib/itinerary-ingest.js'), zlib = require('zlib');
const { pdfText } = require(ROOT + '/lib/pdftext.js');
const crlf = s => s.replace(/\r?\n/g, '\r\n');
const eml = (ct, body, extra = '') => Buffer.from(crlf(`From: a@b.example\nDate: Mon, 1 Feb 2027 09:00:00 +1100\nSubject: x\n${extra}Content-Type: ${ct}\n\n`) + body, 'latin1');
const rep = (s, n) => s.repeat(n);
const cases = {};
const T = (name, input) => { cases[name] = input; };
/* text / regex */
T('paste: "booking" + 49,000 spaces', { text: 'booking' + rep(' ', 49000) + '!' });
T('paste: "booking reference" + spaces, 200 times', { text: rep('booking reference ' + rep(' ', 240) + '!\n', 190) });
T('paste: 50,000 of "confirmation number "', { text: rep('confirmation number ', 2500) });
T('paste: 12,000 "4 Mar "', { text: 'Booking reference: K4TR9P QF504 Sydney (SYD) to Brisbane (BNE) ' + rep('4 Mar ', 8000) });
T('paste: 10,000 flight numbers', { text: 'Booking reference: K4TR9P\n' + rep('QF504 (SYD) (BNE) 4 Mar 2027 07:05\n', 1300) });
T('paste: 50,000 "-" and "_" rules', { text: rep('__________\n', 2200) + rep('-----Original Message-----\n', 900) });
T('paste: 1-9- runs for the date regex', { text: rep('1 - - - - - - - - - - ', 2300) });
/* html */
T('html: 200,000 "<"', { name: 'a.eml', data: eml('text/html', rep('<', 200000)) });
T('html: 25,000 unclosed <script', { name: 'a.eml', data: eml('text/html', rep('<script>', 25000)) });
T('html: 20,000 unclosed ld+json blocks', { name: 'a.eml', data: eml('text/html', rep('<script type="application/ld+json">{', 5500)) });
T('html: 66,000 "<a " (microdata)', { name: 'a.eml', data: eml('text/html', rep('<a ', 66000)) });
T('html: 4 MB one tag', { name: 'a.eml', data: eml('text/html', '<a ' + rep('x', 4e6 - 400)) });
T('html: microdata 30,000 nested itemscope', { name: 'a.eml', data: eml('text/html', rep('<div itemscope itemtype="http://schema.org/FlightReservation" itemprop="reservationFor">', 2200)) });
T('html: entity bomb', { name: 'a.eml', data: eml('text/html', rep('&#x10FFFF;&amp;&#0;&#99999999;', 6000)) });
/* JSON-LD */
const deep = n => rep('{"@graph":', n) + '{"@type":"FlightReservation"}' + rep('}', n);
T('jsonld: @graph nested 8,000 deep', { name: 'a.eml', data: eml('text/html', '<script type="application/ld+json">' + deep(8000) + '</script>') });
T('jsonld: array nested 20,000 deep', { name: 'a.eml', data: eml('text/html', '<script type="application/ld+json">' + rep('[', 20000) + rep(']', 20000) + '</script>') });
T('jsonld: __proto__ and odd types', { name: 'a.eml', data: eml('text/html', '<script type="application/ld+json">' + '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"@type":["FlightReservation",7,null,{"a":1}],"reservationNumber":{"@value":["x"]},"reservationFor":[[["x"]]],"underName":[7,null,{"name":{"name":{"name":"x"}}}]}' + '</script><script type="application/ld+json">{"@type":"LodgingReservation","reservationFor":"a string","checkinDate":20270304,"checkoutDate":{"toString":"x"}}</script><script type="application/ld+json">{"@type":"RentalCarReservation","pickupLocation":7,"reservationFor":null,"pickupTime":[]}</script><script type="application/ld+json">{"@type":"TrainReservation","reservationFor":{"departureStation":"x","arrivalStation":[null]}}</script><script type="application/ld+json">{"@type":"EventReservation","reservationFor":{"location":"x","startDate":"not a date"}}</script>') });
T('jsonld: 100,000 items in one array', { name: 'a.eml', data: eml('text/html', '<script type="application/ld+json">[' + rep('{"@type":"FlightReservation","reservationFor":{"@type":"Flight","flightNumber":"QF1"}},', 2400).slice(0, -1) + ']</script>') });
/* MIME */
const nest = n => { let b = 'inner'; for (let i = 0; i < n; i++) b = crlf(`--b${i}\nContent-Type: multipart/mixed; boundary="b${i + 1}"\n\n`) + b + crlf(`\n--b${i}--\n`); return b; };
T('mime: multipart nested 3,000 deep', { name: 'a.eml', data: eml('multipart/mixed; boundary="b0"', (() => { let s = ''; for (let i = 0; i < 3000; i++) s += `--b${i}\r\nContent-Type: multipart/mixed; boundary="b${i + 1}"\r\n\r\n`; return s; })()) });
T('mime: message/rfc822 nested 40 deep', { name: 'a.eml', data: (() => { let m = eml('text/plain', 'Booking reference: K4TR9P QF504 Sydney (SYD) to Brisbane (BNE) 4 Mar 2027 07:05 08:35'); for (let i = 0; i < 40; i++) m = eml('message/rfc822', m.toString('latin1')); return m; })() });
T('mime: 5,000 parts', { name: 'a.eml', data: eml('multipart/mixed; boundary="p"', rep('--p\r\nContent-Type: application/octet-stream\r\n\r\nxxxx\r\n', 5000) + '--p--') });
T('mime: empty boundary', { name: 'a.eml', data: eml('multipart/mixed; boundary=""', 'x\r\n--\r\ny') });
T('mime: boundary of regex characters', { name: 'a.eml', data: eml('multipart/mixed; boundary="(.*+?^$|[\\\\"', '--(.*+?^$|[\\\r\nContent-Type: text/plain\r\n\r\nhi\r\n--(.*+?^$|[\\--') });
T('mime: 4 MB header, no newline', { name: 'a.eml', data: Buffer.from('From: a@b.example\r\nSubject: ' + rep('A', 4e6 - 200)) });
T('mime: 400,000 header lines', { name: 'a.eml', data: Buffer.from('From: a@b.example\r\n' + rep('X-A: b\r\n', 400000) + '\r\nbody') });
T('mime: 4 MB of folded header', { name: 'a.eml', data: Buffer.from('From: a@b.example\r\nSubject: x' + rep('\r\n y', 900000) + '\r\n\r\nbody') });
T('mime: base64 part that is not base64', { name: 'a.eml', data: eml('text/calendar', rep('!!!!', 100000), 'Content-Transfer-Encoding: base64\n') });
T('mime: quoted-printable of 1 MB "="', { name: 'a.eml', data: eml('text/plain', rep('=', 1e6), 'Content-Transfer-Encoding: quoted-printable\n') });
T('mime: 60,000 encoded words in the subject', { name: 'a.eml', data: Buffer.from('From: a@b.example\r\nSubject: ' + rep('=?utf-8?B?eA==?= ', 400) + '\r\n\r\nx') });
T('mime: attached .eml that attaches itself by name', { name: 'a.eml', data: eml('multipart/mixed; boundary="s"', '--s\r\nContent-Type: application/octet-stream; name="a.eml"\r\n\r\nFrom: a@b.example\r\nContent-Type: multipart/mixed; boundary="s"\r\n\r\n--s\r\nContent-Type: application/octet-stream; name="b.eml"\r\n\r\nFrom: x@y.example\r\n\r\nhello\r\n--s--') });
/* ics */
T('ics: 200,000 lines', { name: 'a.ics', data: Buffer.from('BEGIN:VCALENDAR\n' + rep('BEGIN:VEVENT\nSUMMARY:x\nDTSTART:20270304T070500Z\nEND:VEVENT\n', 50000) + 'END:VCALENDAR') });
T('ics: one 4 MB line', { name: 'a.ics', data: Buffer.from('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20270304T070500Z\nSUMMARY:' + rep('QF504 SYD-BNE ', 280000) + '\nEND:VEVENT\nEND:VCALENDAR') });
T('ics: 4 MB of folded continuation', { name: 'a.ics', data: Buffer.from('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20270304T070500Z\nDESCRIPTION:x' + rep('\n y', 1300000) + '\nEND:VEVENT\nEND:VCALENDAR') });
T('ics: bad dates, bad TZID, never closed', { name: 'a.ics', data: Buffer.from('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;TZID=../../etc/passwd:20271399T256199\nDTEND;TZID=Mars/Olympus:99999999T999999\nSUMMARY:Flight QF 504 SYD-BNE\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20270230\nDTEND;VALUE=DATE:20270101\nSUMMARY:Hotel stay\n') });
T('ics: params with no "=" and __proto__', { name: 'a.ics', data: Buffer.from('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;;;;X;__proto__=1;TZID:20270304T070500\nSUMMARY;LANGUAGE:Stay at <script>alert(1)</script>\nEND:VEVENT\nEND:VCALENDAR') });
/* zip / pkpass */
const z = (files, deflate) => M.zip(files, deflate);
T('pkpass: zip bomb, 200 MB of zeros in pass.json', { name: 'a.pkpass', data: z({ 'pass.json': Buffer.alloc(200e6) }) });
T('pkpass: sizes in the directory lie (4 bytes claimed, 50 MB inside)', { name: 'a.pkpass', data: (() => { const b = z({ 'pass.json': Buffer.alloc(50e6, 0x20) }); const d = b.indexOf(Buffer.from([0x50, 0x4b, 1, 2])); b.writeUInt32LE(4, d + 24); return b; })() });
T('pkpass: 21 entries', { name: 'a.pkpass', data: z(Object.fromEntries(Array.from({ length: 21 }, (_, i) => ['f' + i, 'x']))) });
T('pkpass: 65,535 entries claimed', { name: 'a.pkpass', data: (() => { const b = z({ 'pass.json': '{}' }); b.writeUInt16LE(65535, b.length - 22 + 10); return b; })() });
T('pkpass: directory offset past the end', { name: 'a.pkpass', data: (() => { const b = z({ 'pass.json': '{}' }); b.writeUInt32LE(0xfffffff0, b.length - 22 + 16); return b; })() });
T('pkpass: local header offset past the end', { name: 'a.pkpass', data: (() => { const b = z({ 'pass.json': '{}' }); const d = b.indexOf(Buffer.from([0x50, 0x4b, 1, 2])); b.writeUInt32LE(0x7fffffff, d + 42); return b; })() });
T('pkpass: truncated', { name: 'a.pkpass', data: z({ 'pass.json': '{"boardingPass":{}}' }).subarray(0, 40) });
T('pkpass: path traversal name', { name: 'a.pkpass', data: z({ '../../../../tmp/pm-zip-escape.txt': 'x', 'pass.json': '{"boardingPass":{"transitType":"PKTransitTypeAir"}}' }) });
T('pkpass: pass.json is "null"', { name: 'a.pkpass', data: z({ 'pass.json': 'null' }) });
T('pkpass: pass.json with wrong types', { name: 'a.pkpass', data: z({ 'pass.json': JSON.stringify({ boardingPass: { transitType: 'PKTransitTypeAir', primaryFields: 'x', headerFields: [null, 7, { key: {}, value: {} }], auxiliaryFields: { length: 1e9 } }, semantics: { seats: 'x', passengerName: 7, flightNumber: {}, airlineCode: [], departureAirportCode: { toString: 1 }, currentDepartureDate: [] }, relevantDate: {} }) }) });
T('pkpass: __proto__ in pass.json', { name: 'a.pkpass', data: z({ 'pass.json': '{"__proto__":{"polluted":"yes"},"boardingPass":{"transitType":"PKTransitTypeAir","__proto__":{"polluted":"yes"}},"semantics":{"__proto__":{"polluted":"yes"}}}' }) });
T('pkpass: 2 MB pass.json nested 100,000 deep', { name: 'a.pkpass', data: z({ 'pass.json': rep('[', 100000) + rep(']', 100000) }) });
T('pkpass: a zip that is not named .pkpass', { name: 'a.zip', data: z({ 'pass.json': '{}' }) });
T('pkpass: stored (not deflated) 3 MB entry', { name: 'a.pkpass', data: z({ 'pass.json': Buffer.alloc(3e6, 0x20) }, false) });
T('pkpass: unsupported method 14', { name: 'a.pkpass', data: (() => { const b = z({ 'pass.json': '{}' }); const d = b.indexOf(Buffer.from([0x50, 0x4b, 1, 2])); b.writeUInt16LE(14, d + 10); return b; })() });
/* type tricks */
T('pdf: magic bytes then garbage', { name: 'a.pdf', data: Buffer.concat([Buffer.from('%PDF-1.7\n'), require('crypto').randomBytes(300000)]) });
T('pdf: named .pdf but HTML', { name: 'a.pdf', data: Buffer.from('<html><script>alert(1)</script></html>') });
T('image: PNG magic then script', { name: 'a.png', data: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.from('<script>alert(1)</script>')]) });
T('heic', { name: 'a.heic', data: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic')]) });
T('svg with script', { name: 'a.svg', data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>') });
T('empty file', { name: 'a.eml', data: Buffer.alloc(0) });
T('binary noise named .eml', { name: 'a.eml', data: require('crypto').randomBytes(100000) });
T('utf-16 text with a BOM', { name: 'a.ics', data: Buffer.from('﻿BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20270304T070500Z\nSUMMARY:x\nEND:VEVENT\nEND:VCALENDAR', 'utf16le') });

const names = Object.keys(cases);
if (process.argv[2] === 'one') {
  (async () => { const name = names[+process.argv[3]], input = cases[name]; const t = process.hrtime.bigint(); let out, err = null;
    try { out = await R.read(input.text != null ? { text: input.text } : input, { pdfText, now: Date.parse('2026-12-01T00:00:00Z'), country: 'AU' }); if (out.items.length) G.assess(out, { now: Date.parse('2026-12-01T00:00:00Z'), trip: { id: 't', conf: null }, tripId: 't', country: 'AU', userName: 'Sam Example', senderOk: true, existing: [] }); } catch (e) { err = e; }
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    process.stdout.write(JSON.stringify({ ms, res: err ? 'THREW ' + String(err.message).slice(0, 70) : out.kind + '/' + out.status + '/' + out.items.length + ' items' + (out.error ? ' (' + out.error + ')' : ''), polluted: ({}).polluted || null, escaped: require('fs').existsSync('/tmp/pm-zip-escape.txt') })); process.exit(0); })();
} else {
  const { spawnSync } = require('child_process'); const slow = [], threw = [], hung = [], over1 = [], bad = [];
  names.forEach((name, i) => { const r = spawnSync(process.execPath, [__filename, 'one', String(i)], { timeout: 20000, encoding: 'utf8', maxBuffer: 1e7 });
    let o = null; try { o = JSON.parse(r.stdout); } catch (e) { }
    if (!o) { hung.push(name); console.log('  >20 s  ' + name + '  → ' + (r.error && r.error.code === 'ETIMEDOUT' ? 'STILL RUNNING AFTER 20 s (killed)' : 'died: ' + String(r.stderr).split('\n').find(l => /Error|error/.test(l)))); return; }
    console.log(String(o.ms.toFixed(0)).padStart(6) + ' ms  ' + name + '  → ' + o.res + (o.polluted ? ' POLLUTED' : '') + (o.escaped ? ' ESCAPED' : ''));
    if (o.ms > 2000) slow.push(name + ' ' + (o.ms / 1000).toFixed(1) + ' s'); if (o.ms > 1000) over1.push(name); if (/^THREW/.test(o.res)) threw.push(name); if (o.polluted || o.escaped) bad.push(name); });
  console.log(`\n${names.length} inputs; over 20 s or died: ${hung.length} [${hung.join('; ')}]; 2 to 20 s: ${slow.length} [${slow.join('; ')}]; threw out of read(): ${threw.length} [${threw.join('; ')}]`);
  if (process.argv.includes('--gate') && (hung.length || threw.length || over1.length || bad.length)) { console.log('GATE FAIL: over 1 s ' + over1.join('; ') + (bad.length ? '; polluted or escaped ' + bad.join('; ') : '')); process.exit(1); }
}
