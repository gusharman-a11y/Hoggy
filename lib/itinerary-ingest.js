'use strict';
/* ingest(): one received thing -> a source row, its stored original and its items (itinerary spec 4.1, 4.4). Every door
   (upload, paste, and from slice 5 the forwarding webhook) goes through here, so they all file and review the same way.
   - The same content twice is a no-op: content_hash is unique per user ({ duplicate: true }, the first reading's items).
   - assess() decides filing (4.4): an item files itself only when it came from a calendar file or a wallet pass (email
     markup waits: review r5c M1), every critical field is present and valid, every zone is known, the trip is decisive, and no
     Outside trip dates / Different name / Clashes applies. Anything else waits in review, filled in.
   - An item with the dedupe key of one the doctor already has is not added again (changes and cancellations: slice 5).
   - Places with no airport code carry a country: the one the document states, else the trip conference's (review r1b). */
const crypto = require('node:crypto');
const I = require('./itinerary.js');
const R = require('./itinerary-read.js');
const TPL = require('./itinerary-templates.js');

const STRUCTURED = new Set(['ics', 'pkpass', 'jsonld', 'microdata']);
/* Only what the doctor can open and see files itself: a calendar file and a wallet pass. Booking data hidden in an email
   (JSON-LD, microdata) fills the booking but always waits for one tap (review r5c, M1 and decision 1): no check against
   the visible text can know what a mail client will draw. */
const FILES_ITSELF = new Set(['ics', 'pkpass']), MARKUP = new Set(['jsonld', 'microdata']);
const READ_FROM_MARKUP = 'Read from the email’s hidden booking data: check each detail';
const LABEL = { ics: 'Calendar file', pkpass: 'Wallet pass', jsonld: 'Email', microdata: 'Email', generic: 'Email', template: 'Email' };
const SOURCE_LABEL = (how, kind) => how === 'ics' || how === 'pkpass' ? LABEL[how] : kind === 'pdf' ? 'PDF' : kind === 'text' ? 'Pasted text' : 'Email';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
/* the surname: "Sam Example", "MR SAM EXAMPLE", "EXAMPLE/SAM DR" (a pass or ticket: surname before the slash), "Dr Sam
   Example (2 adults)" -> "example" */
const TITLES = /^(mr|mrs|ms|miss|mx|dr|mstr|prof|sir|dame)\.?$/i;
const surname = n => {
  let s = String(n || '').replace(/\(.*?\)/g, ' ').trim(); if (!s) return '';
  if (s.includes('/')) return s.split('/')[0].trim().split(/\s+/).pop().toLowerCase().replace(/[^a-z'-]/g, '');
  const w = s.split(/\s+/).filter(x => !TITLES.test(x)); return (w.pop() || '').toLowerCase().replace(/[^a-z'-]/g, '');
};

/* the trip's window: [start - 3 - days before, end + 3 + days after] (4.6 rule 3) */
function windowOf(trip) {
  if (!trip || !trip.conf || !trip.conf.start) return null;
  const p = trip.plan || {}, b = Math.max(0, Math.min(30, +p.before || 0)), a = Math.max(0, Math.min(30, +p.after || 0));
  return { from: I.addDays(trip.conf.start, -3 - b), to: I.addDays(trip.conf.end || trip.conf.start, 3 + a) };
}
/* candidates from a reader -> items with review, reasons and confidence (4.4) */
function assess(result, ctx) {
  const out = [], win = windowOf(ctx.trip), me = surname(ctx.userName), now = ctx.now || Date.now();
  for (const c of result.items) {
    const how = c._how, cand = { ...c }, why = [].concat(c._why || []), guestNames = [].concat(c._names || []), tpl = c._tpl ? TPL.TEMPLATES.find(x => x.id === c._tpl) : null, files = !!c._files;
    for (const k of Object.keys(cand)) if (k[0] === '_') delete cand[k];
    for (const k of ['from', 'to']) if (cand[k] && !cand[k].code && !cand[k].country && ctx.country) cand[k] = { ...cand[k], country: ctx.country };
    const v = I.validate(cand, { now }); if (!v.item || !v.item.startLocal || Object.keys(v.errors).length) continue; /* an import that fails validation is not created (review r5b, fix 3) */
    const it = v.item, reasons = new Set(), structured = FILES_ITSELF.has(how) || files; /* files: a verified template agreed with the email's markup on every field (r5c D) */
    const problems = { ...v.problems, ...v.errors };
    why.forEach((w, k) => { problems['why' + k] = w; }); /* the reader's own doubts: markup that disagrees with the text, a calendar entry */
    /* a stated UTC offset must agree with the place's zone (a wrong offset in a file is a question, not a fact) */
    for (const o of result.offsets || []) {
      const a = I.airport(o.code); if (!a) continue;
      const stated = Date.parse(o.x.local + ':00Z') - o.x.offset * 60e3, r = I.toInstant(o.x.local, a.tz);
      if (r.utc != null && r.utc !== stated && (it.from.code === o.code || it.to.code === o.code)) problems.offset = 'The stated time zone does not match the airport';
    }
    if (!structured || Object.keys(problems).length) reasons.add('Check details');
    if (!ctx.trip) reasons.add('Which trip?');
    else if (win && it.startLocal && (it.startLocal.slice(0, 10) < win.from || it.startLocal.slice(0, 10) > win.to)) reasons.add('Outside trip dates');
    const names = [].concat((it.details || {}).passengers || [], guestNames); /* passengers, and a stay's guest (review r5b, fix 3) */
    if (me && names.length && !names.some(n => surname(n) === me)) reasons.add('Different name');
    const clash = (ctx.existing || []).concat(out.map(x => x.item)).some(o => o !== it && o.status !== 'cancelled' && o.tripId === ctx.tripId && (
      (o.kind === 'flight' && it.kind === 'flight' && o.startUtc != null && it.startUtc != null && o.endUtc != null && it.endUtc != null && o.startUtc < it.endUtc && it.startUtc < o.endUtc && o.dedupeKey !== it.dedupeKey) ||
      (o.kind === 'stay' && it.kind === 'stay' && o.startLocal < it.endLocal && it.startLocal < o.endLocal && o.dedupeKey !== it.dedupeKey)));
    if (clash) reasons.add('Clashes');
    if (!ctx.senderOk) reasons.add('New sender');
    const crit = I.criticalOf(it), complete = I.CRITICAL[it.kind].every(k => crit[k] != null && crit[k] !== '');
    const confidence = (structured || MARKUP.has(how)) && !Object.keys(problems).length ? 'high' : complete && !v.errors.startLocal ? 'medium' : 'low';
    /* why it waits, in words (review r5, fix 9): each problem, and for a text reading, that it was read from text */
    const whyLines = [...new Set([...Object.entries(problems).map(([k, m]) => I.problemLine(k, m)), ...(how === 'generic' ? [READ_FROM_TEXT] : []), ...(MARKUP.has(how) && !why.length && !files ? [READ_FROM_MARKUP] : []), ...(how === 'template' && tpl ? [TPL.TEMPLATE_WHY(tpl)] : [])])];
    out.push({ item: it, how, review: reasons.size > 0, reasons: [...reasons], confidence, problems, why: whyLines });
  }
  return out;
}

const READ_FROM_TEXT = 'Read from the text, not from booking data: check each detail';
/* slice 4 C: patient markers drop a reading unless it is plainly the doctor's own: a passenger or guest with the account
   holder's surname, or a multi-day event read from a calendar file */
function ownBooking(result, userName) {
  const me = surname(userName);
  return (result.items || []).some(c => (me && [].concat((c.details || {}).passengers || [], c._names || []).some(n => surname(n) === me))
    || (c._how === 'ics' && c.kind === 'event' && c.startLocal && c.endLocal && String(c.endLocal).slice(0, 10) > String(c.startLocal).slice(0, 10)));
}
const ID = () => crypto.randomBytes(12).toString('hex');
const { readBounded } = require('./itinerary-worker.js');
/* -> { duplicate, source, itemIds, linkedIds } | { unsupported } | { nothing: { kind, clinical, timedOut } }.
   Nothing is stored unless a booking was found (review r5, fix 7): no source row and no original for a photo, a document
   with no booking, patient mail (fix 6), or a reading stopped at the ceiling. Reading happens in a worker with a 5 s
   ceiling (lib/itinerary-worker.js); `read` replaces it in tests. */
async function ingest({ db, now, user, input, trip, read }) {
  const t0 = now(), data = input.text != null ? Buffer.from(String(input.text).replace(/\r\n?/g, '\n').trim(), 'utf8') : input.data;
  const hash = sha(Buffer.concat([Buffer.from((input.text != null ? 'text' : 'file') + ':'), data]));
  const prev = await db.get('SELECT id, kind, parser, status FROM itin_sources WHERE user_id=? AND content_hash=?', user.id, hash);
  if (prev) {
    const rows = await db.all('SELECT id FROM itin_items WHERE user_id=? AND (first_source_id=? OR source_id=?)', user.id, prev.id, prev.id);
    return { duplicate: true, source: prev, itemIds: rows.map(r => r.id) };
  }
  const country = (trip && trip.conf && (trip.conf.countryCode || I.ccOf(trip.conf.country))) || '';
  const what = input.text != null ? { text: input.text } : { name: input.name, type: input.type, data };
  if (input.text == null && R.kindOf(what) === 'unsupported') return { unsupported: true };
  let result; try { result = await (read || readBounded)(what, { now: t0, country }); } catch (e) { result = { kind: 'unknown', items: [], offsets: [], meta: {}, failed: true }; }
  if (result.kind === 'unsupported') return { unsupported: true };
  const existing = (await db.all('SELECT id, trip_id, kind, status, dedupe_key, start_local, end_local, start_utc, end_utc FROM itin_items WHERE user_id=?', user.id))
    .map(r => ({ id: r.id, tripId: r.trip_id, kind: r.kind, status: r.status, dedupeKey: r.dedupe_key, startLocal: r.start_local, endLocal: r.end_local, startUtc: r.start_utc, endUtc: r.end_utc }));
  if (result.clinical && !ownBooking(result, user.name)) return { nothing: { kind: result.kind, clinical: true } };
  let assessed = []; try { assessed = assess(result, { now: t0, trip, tripId: trip ? trip.id : null, country, userName: user.name, senderOk: true, existing }); } catch (e) { assessed = []; }
  if (!assessed.length) return { nothing: { kind: result.kind, clinical: !!result.clinical, timedOut: !!result.timedOut } };
  const sid = ID(), fid = 'it-' + ID(), channel = input.text != null ? 'paste' : 'upload';
  const kind = result.kind === 'eml' ? 'eml' : result.kind === 'zip' ? 'pkpass' : ['ics', 'pkpass', 'pdf', 'image', 'text'].includes(result.kind) ? result.kind : 'text';
  const name = String(input.name || (channel === 'paste' ? 'pasted.txt' : 'file')).replace(/[^\w.\- ]/g, '_').slice(0, 100);
  const ftype = channel === 'paste' ? 'text/plain' : { eml: 'message/rfc822', ics: 'text/calendar', pkpass: 'application/vnd.apple.pkpass', pdf: 'application/pdf' }[kind] || String(input.type || 'application/octet-stream').slice(0, 60);
  const made = [], linked = [];
  await db.tx(async t => {
    await t.run('INSERT INTO files(id,user_id,name,type,data) VALUES(?,?,?,?,?)', fid, user.id, name, ftype, data);
    await t.run('INSERT INTO itin_sources(id,user_id,channel,kind,sender,sender_domain,orig_sender,orig_domain,subject,msg_date,content_hash,file_id,hint_tag,parser,status,created,purge_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      sid, user.id, channel, kind, null, null, result.meta.origSender || null, result.meta.origSender ? result.meta.origSender.split('@')[1] : null, String(result.meta.subject || '').slice(0, 200) || null,
      result.meta.msgDate || t0, hash, fid, null, result.parser.slice(0, 40), result.status, t0, t0 + 90 * 864e5);
    for (const a of assessed) {
      const it = a.item, dup = existing.find(x => x.dedupeKey === it.dedupeKey);
      if (dup) { await t.run('UPDATE itin_items SET source_id=? WHERE id=? AND user_id=?', sid, dup.id, user.id); linked.push(dup.id); continue; }
      const src = { src: sid, how: a.how, label: SOURCE_LABEL(a.how, kind), at: t0 }, fields = {};
      for (const k of ['title', 'provider', 'providerRef', 'startLocal', 'endLocal', 'from', 'to', 'details']) { const x = it[k]; if (x != null && x !== '' && !(typeof x === 'object' && !Object.keys(x).length)) fields[k] = src; }
      if (a.why.length) fields.startLocal = { ...src, why: a.why.slice(0, 6) }; /* why it waits; editing the start replaces it */
      const f = it.from || {}, to = it.to || {}, id = ID();
      const row = { id, user_id: user.id, trip_id: trip ? trip.id : null, kind: it.kind, status: 'active', review: a.review ? 1 : 0, reasons: JSON.stringify(a.reasons), confidence: a.confidence,
        title: it.title || null, provider: it.provider || null, provider_ref: it.providerRef || null, dedupe_key: it.dedupeKey, start_local: it.startLocal, end_local: it.endLocal, start_tz: it.startTz || null, end_tz: it.endTz || null,
        start_utc: it.startUtc, end_utc: it.endUtc, from_name: f.name || null, from_code: f.code || null, from_addr: f.addr || null, from_lat: f.lat ?? null, from_lng: f.lng ?? null,
        to_name: to.name || null, to_code: to.code || null, to_addr: to.addr || null, to_lat: to.lat ?? null, to_lng: to.lng ?? null, details: JSON.stringify(it.details || {}), fields_src: JSON.stringify(fields),
        first_source_id: sid, source_id: sid, history: '[]', hide_shared: 0, receipt_ref: null, created: t0, updated: t0, version: 1 };
      const k = Object.keys(row);
      await t.run(`INSERT INTO itin_items(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...k.map(x => row[x]));
      existing.push({ id, tripId: row.trip_id, kind: it.kind, status: 'active', dedupeKey: it.dedupeKey });
      made.push(id);
    }
  });
  return { duplicate: false, source: { id: sid, kind, parser: result.parser, status: result.status }, itemIds: made, linkedIds: linked, error: result.error || null };
}

/* tools/itinerary-score.js: read one fixture as an upload while signed in, on a trip whose window holds it (so the
   filing decision is the reader's own) */
async function ingestFixture(buf, { name }) {
  const text = /\.txt$/i.test(name) ? buf.toString('utf8') : null;
  const { pdfText } = require('./pdftext.js');
  let result; try { result = await R.read(text != null ? { text } : { name, data: buf }, { pdfText, now: Date.parse('2026-12-01T00:00:00Z'), country: 'AU' }); } catch (e) { result = { items: [], offsets: [] }; }
  if (result.clinical && !ownBooking(result, 'Sam Example')) return { items: [] };
  const trip = { id: 'fixture', conf: null };
  return { items: assess(result, { now: Date.parse('2026-12-01T00:00:00Z'), trip, tripId: 'fixture', country: 'AU', userName: 'Sam Example', senderOk: true, existing: [] }).map(a => ({ ...a.item, review: a.review ? 1 : 0, reasons: a.reasons, confidence: a.confidence })) };
}

module.exports = { surname, ownBooking, READ_FROM_MARKUP, READ_FROM_TEXT, ingest, assess, ingestFixture, windowOf, SOURCE_LABEL };
