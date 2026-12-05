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
const SOURCE_LABEL = (how, kind) => how === 'claude' ? 'Read by Claude' : how === 'ics' || how === 'pkpass' ? LABEL[how] : kind === 'pdf' ? 'PDF' : kind === 'text' ? 'Pasted text' : 'Email';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const L = require('./itinerary-lifecycle.js');
const surname = L.surname;

/* the trip's window: [start - 3 - days before, end + 3 + days after] (4.6 rule 3) */
const windowOf = L.windowOf;
/* candidates from a reader -> items with review, reasons and confidence (4.4) */
function assess(result, ctx) {
  const out = [], me = surname(ctx.userName), now = ctx.now || Date.now();
  for (const c of result.items) {
    const how = c._how, cand = { ...c }, why = [].concat(c._why || []), guestNames = [].concat(c._names || []), tpl = c._tpl ? TPL.TEMPLATES.find(x => x.id === c._tpl) : null, files = !!c._files;
    for (const k of Object.keys(cand)) if (k[0] === '_') delete cand[k];
    for (const k of ['from', 'to']) if (cand[k] && !cand[k].code && !cand[k].country && ctx.country) cand[k] = { ...cand[k], country: ctx.country };
    const v = I.validate(cand, { now }); if (!v.item || !v.item.startLocal || Object.keys(v.errors).length) continue; /* an import that fails validation is not created (review r5b, fix 3) */
    let it = v.item; const reasons = new Set(), structured = FILES_ITSELF.has(how) || files; /* files: a verified template agreed with the email's markup on every field (r5c D) */
    /* the trip: the one the doctor chose, else rules 1 to 4 (4.6; slice 5) */
    let trip = ctx.trip || null;
    if (!trip && ctx.trips) { const m = L.matchTrip({ ...it, _names: guestNames }, ctx.trips, { hint: ctx.hint, mentions: ctx.mentions }); if (m) trip = m.trip; }
    /* the matched trip's country for places that name none, so their zone is known (review r10, fix 7) */
    const tcc = trip && trip.conf && (trip.conf.countryCode || I.ccOf(trip.conf.country));
    if (tcc && !ctx.country && ['from', 'to'].some(k => cand[k] && !cand[k].code && !cand[k].country && (cand[k].name || cand[k].addr))) {
      for (const k of ['from', 'to']) if (cand[k] && !cand[k].code && !cand[k].country) cand[k] = { ...cand[k], country: tcc };
      const v2 = I.validate(cand, { now }); if (v2.item && !Object.keys(v2.errors).length) { Object.assign(v, v2); it = v.item; }
    }
    const tripId = trip ? trip.id : null, win = windowOf(trip);
    const problems = { ...v.problems, ...v.errors };
    why.forEach((w, k) => { problems['why' + k] = w; }); /* the reader's own doubts: markup that disagrees with the text, a calendar entry */
    /* a stated UTC offset must agree with the place's zone (a wrong offset in a file is a question, not a fact) */
    for (const o of result.offsets || []) {
      const a = I.airport(o.code); if (!a) continue;
      const stated = Date.parse(o.x.local + ':00Z') - o.x.offset * 60e3, r = I.toInstant(o.x.local, a.tz);
      if (r.utc != null && r.utc !== stated && (it.from.code === o.code || it.to.code === o.code)) problems.offset = 'The stated time zone does not match the airport';
    }
    if (how === 'claude') reasons.add('Read by Claude'); /* every Claude reading waits for the doctor (spec 4.9, slice 8) */
    else if (!structured || Object.keys(problems).length) reasons.add('Check details');
    if (!trip) reasons.add('Which trip?');
    else if (win && it.startLocal && (it.startLocal.slice(0, 10) < win.from || it.startLocal.slice(0, 10) > win.to)) reasons.add('Outside trip dates');
    const names = [].concat((it.details || {}).passengers || [], guestNames); /* passengers, and a stay's guest (review r5b, fix 3) */
    if (me && names.length && !names.some(n => surname(n) === me)) reasons.add('Different name');
    const clash = (ctx.existing || []).concat(out.map(x => x.item)).some(o => o !== it && o.status !== 'cancelled' && o.tripId === tripId && tripId != null && (
      (o.kind === 'flight' && it.kind === 'flight' && o.startUtc != null && it.startUtc != null && o.endUtc != null && it.endUtc != null && o.startUtc < it.endUtc && it.startUtc < o.endUtc && o.dedupeKey !== it.dedupeKey) ||
      (o.kind === 'stay' && it.kind === 'stay' && o.startLocal < it.endLocal && it.startLocal < o.endLocal && o.dedupeKey !== it.dedupeKey)));
    if (clash) reasons.add('Clashes');
    if (!ctx.senderOk) reasons.add('New sender');
    const crit = I.criticalOf(it), complete = I.CRITICAL[it.kind].every(k => crit[k] != null && crit[k] !== '');
    const confidence = how === 'claude' ? 'low' : (structured || MARKUP.has(how)) && !Object.keys(problems).length ? 'high' : complete && !v.errors.startLocal ? 'medium' : 'low';
    /* why it waits, in words (review r5, fix 9): each problem, and for a text reading, that it was read from text */
    const whyLines = [...new Set([...Object.entries(problems).map(([k, m]) => I.problemLine(k, m)), ...(how === 'generic' ? [READ_FROM_TEXT] : []), ...(MARKUP.has(how) && !why.length && !files ? [READ_FROM_MARKUP] : []), ...(how === 'template' && tpl ? [TPL.TEMPLATE_WHY(tpl)] : [])])];
    out.push({ item: it, how, review: reasons.size > 0, reasons: [...reasons], confidence, problems, why: whyLines, tripId, names: guestNames });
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
async function ingest({ db, now, user, input, trip, read, trips, hint, channel, sender, senderOk = true, mentions, keepUnread, reuse }) {
  const t0 = now(), data = input.text != null ? Buffer.from(String(input.text).replace(/\r\n?/g, '\n').trim(), 'utf8') : input.data;
  const hash = sha(Buffer.concat([Buffer.from((input.text != null ? 'text' : 'file') + ':'), data]));
  const prev = reuse ? null : await db.get('SELECT id, kind, parser, status FROM itin_sources WHERE user_id=? AND content_hash=?', user.id, hash);
  if (prev && prev.status === 'unread') return keepUnread ? { unread: { id: prev.id, kind: prev.kind } } : { nothing: { kind: prev.kind } }; /* kept for Claude, not read yet (slice 8) */
  if (prev) {
    const rows = await db.all('SELECT id FROM itin_items WHERE user_id=? AND (first_source_id=? OR source_id=?)', user.id, prev.id, prev.id);
    return { duplicate: true, source: prev, itemIds: rows.map(r => r.id) };
  }
  const country = (trip && trip.conf && (trip.conf.countryCode || I.ccOf(trip.conf.country))) || '';
  const what = input.text != null ? { text: input.text } : { name: input.name, type: input.type, data };
  if (input.text == null && R.kindOf(what) === 'unsupported') return { unsupported: true };
  let result; try { result = await (read || readBounded)(what, { now: t0, country }); } catch (e) { result = { kind: 'unknown', items: [], offsets: [], meta: {}, failed: true }; }
  if (result.kind === 'unsupported') return { unsupported: true };
  const held = (await db.all(`SELECT ${ITEM_COLS} FROM itin_items WHERE user_id=?`, user.id)).map(rowToItem);
  if (result.clinical && !ownBooking(result, user.name)) return { nothing: { kind: result.kind, clinical: true } };
  let assessed = []; try { assessed = assess(result, { now: t0, trip, trips, hint, mentions, country, userName: user.name, senderOk, existing: held }); } catch (e) { assessed = []; }
  /* a cancellation: the bookings it names (4.3); one naming nothing held creates nothing and keeps nothing */
  const cancelling = result.cancels ? L.cancelMatches(held, result.cancels) : [];
  if (!assessed.length && !cancelling.length) {
    /* nothing found: for a doctor who said yes to Claude reading, keep it as "unread" for POST …/sources/:id/read
       (slice 8): uploads and pastes only, never patient mail or a reading stopped at the ceiling; 7 days at most */
    if (keepUnread && !reuse && !result.clinical && !result.timedOut && !result.failed && ['image', 'pdf', 'text', 'eml'].includes(result.kind) && (!channel || channel === 'upload' || channel === 'paste')) {
      const sid = ID(), fid = 'it-' + ID(), ch = input.text != null ? 'paste' : 'upload', kind = result.kind;
      const name = String(input.name || (ch === 'paste' ? 'pasted.txt' : 'file')).replace(/[^\w.\- ]/g, '_').slice(0, 100);
      const ftype = ch === 'paste' ? 'text/plain' : String(input.type || 'application/octet-stream').slice(0, 60);
      await db.tx(async t => {
        await t.run('INSERT INTO files(id,user_id,name,type,data) VALUES(?,?,?,?,?)', fid, user.id, name, ftype, data);
        await t.run('INSERT INTO itin_sources(id,user_id,channel,kind,content_hash,file_id,parser,status,created,purge_after) VALUES(?,?,?,?,?,?,?,?,?,?)', sid, user.id, ch, kind, hash, fid, 'none', 'unread', t0, t0 + 7 * 864e5);
      });
      return { unread: { id: sid, kind } };
    }
    return { nothing: { kind: result.kind, clinical: !!result.clinical, timedOut: !!result.timedOut } };
  }
  const sid = reuse ? reuse.id : ID(), fid = reuse ? reuse.file_id : 'it-' + ID(), ch = channel || (input.text != null ? 'paste' : 'upload');
  const kind = result.kind === 'eml' ? 'eml' : result.kind === 'zip' ? 'pkpass' : ['ics', 'pkpass', 'pdf', 'image', 'text'].includes(result.kind) ? result.kind : 'text';
  const name = String(input.name || (ch === 'paste' ? 'pasted.txt' : 'file')).replace(/[^\w.\- ]/g, '_').slice(0, 100);
  const ftype = ch === 'paste' ? 'text/plain' : { eml: 'message/rfc822', ics: 'text/calendar', pkpass: 'application/vnd.apple.pkpass', pdf: 'application/pdf' }[kind] || String(input.type || 'application/octet-stream').slice(0, 60);
  const msgDate = result.meta.msgDate || t0, made = [], linked = [], filled = [], changed = [], cancelled = [], used = new Set();
  const srcOf = how => ({ src: sid, how, label: SOURCE_LABEL(how, kind), at: t0, msg: msgDate });
  const senderEmail = sender ? String(sender).toLowerCase().slice(0, 200) : null;
  await db.tx(async t => {
    if (reuse) await t.run('UPDATE itin_sources SET parser=?, status=?, purge_after=? WHERE id=? AND user_id=?', String(result.parser || 'claude').slice(0, 40), 'parsed', t0 + 90 * 864e5, sid, user.id); /* a Claude reading of an unread source */
    else await t.run('INSERT INTO files(id,user_id,name,type,data) VALUES(?,?,?,?,?)', fid, user.id, name, ftype, data);
    if (!reuse) await t.run('INSERT INTO itin_sources(id,user_id,channel,kind,sender,sender_domain,orig_sender,orig_domain,subject,msg_date,content_hash,file_id,hint_tag,parser,status,created,purge_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      sid, user.id, ch, kind, senderEmail, senderEmail ? senderEmail.split('@')[1] || null : null, result.meta.origSender || null, result.meta.origSender ? result.meta.origSender.split('@')[1] : null, String(result.meta.subject || '').slice(0, 200) || null,
      msgDate, hash, fid, hint ? String(hint).slice(0, 40) : null, String(result.parser || 'none').slice(0, 40), result.status || 'parsed', t0, t0 + 90 * 864e5);
    const write = async (e, next, extra) => {
      const v = I.validate(next, { now: t0 }); if (!v.item || Object.keys(v.errors).length) return false;
      const c = colsOf(v.item), set = { ...c, ...extra, source_id: sid, updated: t0 }, k = Object.keys(set);
      await t.run(`UPDATE itin_items SET ${k.map(x => x + '=?').join(', ')}, version=version+1 WHERE id=? AND user_id=?`, ...k.map(x => set[x]), e.id, user.id);
      return true;
    };
    for (const a of assessed) {
      const n = { ...a.item, _names: a.names }, mt = L.findMatch(n, held, used);
      if (mt) {
        const e = mt.item; used.add(e.id);
        const r = L.compare(e, n, { msgDate });
        if (r.type === 'link' || r.type === 'older') { if (r.type === 'link') await t.run('UPDATE itin_items SET source_id=? WHERE id=? AND user_id=?', sid, e.id, user.id); linked.push(e.id); continue; }
        const fs = { ...(e.fieldsSrc || {}) }, keys = Object.keys(L.FIELDS).concat('details').filter(k => k !== 'flight' && JSON.stringify(r.next[k]) !== JSON.stringify(e[k]));
        for (const k of keys) fs[k] = srcOf(a.how);
        if (r.type === 'fill') { if (await write(e, r.next, { fields_src: JSON.stringify(fs) })) filled.push(e.id); continue; } /* a reminder or a boarding pass: no review */
        const history = (e.history || []).concat(r.entry ? [{ ...r.entry, at: t0, src: sid }] : [], r.typed ? [{ ...r.typed, at: t0, src: sid }] : []).slice(-20);
        const reasons = new Set(e.reasons || []); if (r.entry) reasons.add('Changed'); if (r.typed) reasons.add('Typed by you'); if (!senderOk) reasons.add('New sender'); /* a stranger's change never passes unflagged (review r10, fix 3) */
        if (await write(e, r.next, { fields_src: JSON.stringify(fs), history: JSON.stringify(history), reasons: JSON.stringify([...reasons]), review: 1 })) changed.push(e.id);
        continue;
      }
      const it = a.item, src = srcOf(a.how), fields = {};
      for (const k of ['title', 'provider', 'providerRef', 'startLocal', 'endLocal', 'from', 'to', 'details']) { const x = it[k]; if (x != null && x !== '' && !(typeof x === 'object' && !Object.keys(x).length)) fields[k] = src; }
      if (a.why.length) fields.startLocal = { ...src, why: a.why.slice(0, 6) }; /* why it waits; editing the start replaces it */
      const id = ID();
      const row = { id, user_id: user.id, trip_id: a.tripId, ...colsOf(it), status: 'active', review: a.review ? 1 : 0, reasons: JSON.stringify(a.reasons), confidence: a.confidence,
        fields_src: JSON.stringify(fields), first_source_id: sid, source_id: sid, history: '[]', hide_shared: 0, receipt_ref: null, created: t0, updated: t0, version: 1 };
      const k = Object.keys(row);
      await t.run(`INSERT INTO itin_items(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...k.map(x => row[x]));
      held.push({ ...it, id, tripId: a.tripId, status: 'active', reasons: a.reasons, history: [], fieldsSrc: fields }); used.add(id);
      made.push(id);
    }
    for (const e of cancelling) {
      const reasons = new Set(e.reasons || []); reasons.add('Cancelled'); if (!senderOk) reasons.add('New sender');
      const history = (e.history || []).concat([{ kind: 'cancel', at: t0, src: sid, before: { status: e.status } }]).slice(-20);
      await t.run('UPDATE itin_items SET status=?, review=1, reasons=?, history=?, source_id=?, updated=?, version=version+1 WHERE id=? AND user_id=?', 'cancelled', JSON.stringify([...reasons]), JSON.stringify(history), sid, t0, e.id, user.id);
      cancelled.push(e.id);
    }
  });
  return { duplicate: false, source: { id: sid, kind, parser: result.parser, status: result.status }, itemIds: made, linkedIds: [...linked, ...filled, ...changed, ...cancelled], filledIds: filled, changedIds: changed, cancelledIds: cancelled,
    unchanged: !made.length && !filled.length && !changed.length && !cancelled.length, error: result.error || null };
}
/* the item columns, and a row in the form the API and the lifecycle use */
const ITEM_COLS = 'id, trip_id, kind, status, review, reasons, title, provider, provider_ref, dedupe_key, start_local, end_local, start_tz, end_tz, start_utc, end_utc, from_name, from_code, from_addr, from_lat, from_lng, to_name, to_code, to_addr, to_lat, to_lng, details, fields_src, history';
const pj = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } };
const placeOf = (r, p) => { const o = {}; for (const k of ['name', 'code', 'addr']) if (r[p + '_' + k] != null && r[p + '_' + k] !== '') o[k] = r[p + '_' + k]; if (r[p + '_lat'] != null && r[p + '_lng'] != null) { o.lat = r[p + '_lat']; o.lng = r[p + '_lng']; } return o; };
const rowToItem = r => ({ id: r.id, tripId: r.trip_id, kind: r.kind, status: r.status, review: r.review, reasons: pj(r.reasons, []), title: r.title || '', provider: r.provider || '', providerRef: r.provider_ref || '', dedupeKey: r.dedupe_key,
  startLocal: r.start_local, endLocal: r.end_local, startTz: r.start_tz, endTz: r.end_tz, startUtc: r.start_utc, endUtc: r.end_utc, from: placeOf(r, 'from'), to: placeOf(r, 'to'), details: pj(r.details, {}), fieldsSrc: pj(r.fields_src, {}), history: pj(r.history, []) });
const colsOf = it => { const f = it.from || {}, t = it.to || {};
  return { kind: it.kind, title: it.title || null, provider: it.provider || null, provider_ref: it.providerRef || null, dedupe_key: it.dedupeKey, start_local: it.startLocal, end_local: it.endLocal, start_tz: it.startTz || null, end_tz: it.endTz || null,
    start_utc: it.startUtc, end_utc: it.endUtc, from_name: f.name || null, from_code: f.code || null, from_addr: f.addr || null, from_lat: f.lat ?? null, from_lng: f.lng ?? null,
    to_name: t.name || null, to_code: t.code || null, to_addr: t.addr || null, to_lat: t.lat ?? null, to_lng: t.lng ?? null, details: JSON.stringify(it.details || {}) }; };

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

module.exports = { rowToItem, colsOf, ITEM_COLS, surname, ownBooking, READ_FROM_MARKUP, READ_FROM_TEXT, ingest, assess, ingestFixture, windowOf, SOURCE_LABEL };
