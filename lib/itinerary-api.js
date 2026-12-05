'use strict';
/* Itinerary routes (docs/pm/itinerary-spec.md 4.8), slice 1: items typed by the doctor, read, edit, confirm, move, remove.
   Mounted by server.js after the session check, so every handler has a signed-in user `u`.
   - every query is filtered by u.id; another user's item is "not found" (404), never 403, so ids cannot be probed;
   - edits carry the `version` the client last saw: a stale one gets 409 with the current item (two tabs, two phones);
   - fields the doctor types are sourced "user" in fields_src, so a later email never overwrites them unasked (slice 5);
   - times are validated and zoned by lib/itinerary.js; hard errors are 400 with a message per field, problems (unknown
     airport, unknown zone, a clock-change time) save the item and put it in review with "Check details". */
const I = require('./itinerary.js');

const ID = /^[a-f0-9]{24}$/, TRIP = /^[A-Za-z0-9_-]{1,40}$/;
const PER_TRIP = 200, PER_USER = 2000;
const PATIENT_MAIL = 'Looks like patient mail. Nothing was kept'; /* review r5b decision 2 */
const FILE_MAX = 3 * 1024 * 1024, FILE_TOO_LARGE = 'File too large (3 MB max)';
const COLS = '(SELECT sender FROM itin_sources WHERE itin_sources.id=itin_items.first_source_id AND itin_sources.user_id=itin_items.user_id) AS sender, id, user_id, trip_id, kind, status, review, reasons, confidence, title, provider, provider_ref, dedupe_key, start_local, end_local, start_tz, end_tz, start_utc, end_utc, from_name, from_code, from_addr, from_lat, from_lng, to_name, to_code, to_addr, to_lat, to_lng, details, fields_src, first_source_id, source_id, history, hide_shared, receipt_ref, created, updated, version';

const SH = require('./itinerary-share.js'), { originOf } = require('./pages.js');
const shareOut = r => ({ id: r.id, tripId: r.trip_id, options: (() => { try { return JSON.parse(r.options); } catch (e) { return {}; } })(), created: r.created, expires: r.expires, views: r.views || 0, lastViewed: r.last_viewed || null });
function makeItineraryApi({ db, now, rid, readJson, json, err, limited, tripOf, tripsOf, mentions, read, claude = null, pdfText = null, claudeModels }) {
  /* Claude reading (slice 8): `claude` is a client only when ANTHROPIC_API_KEY is set (or the test fake); null otherwise,
     and then nothing below mentions or calls it */
  const CL = require('./itinerary-claude.js');
  const readerChoice = async uid => claude ? ((await db.get('SELECT itin_reader FROM users WHERE id=?', uid)) || {}).itin_reader || null : null;
  const L = require('./itinerary-lifecycle.js');
  const parse = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } };
  const place = (r, p) => { const o = {}; for (const k of ['name', 'code', 'addr']) if (r[p + '_' + k] != null && r[p + '_' + k] !== '') o[k] = r[p + '_' + k]; if (r[p + '_lat'] != null && r[p + '_lng'] != null) { o.lat = r[p + '_lat']; o.lng = r[p + '_lng']; } return o; };
  /* a row -> the item the app sees */
  const out = r => ({ id: r.id, tripId: r.trip_id, kind: r.kind, status: r.status, review: r.review, reasons: parse(r.reasons, []), confidence: r.confidence, title: r.title || '', provider: r.provider || '', providerRef: r.provider_ref || '',
    startLocal: r.start_local, endLocal: r.end_local, startTz: r.start_tz, endTz: r.end_tz, startUtc: r.start_utc, endUtc: r.end_utc, from: place(r, 'from'), to: place(r, 'to'), details: parse(r.details, {}),
    fieldsSrc: parse(r.fields_src, {}), firstSourceId: r.first_source_id, sourceId: r.source_id, history: parse(r.history, []), hideShared: !!r.hide_shared, receiptRef: r.receipt_ref, created: r.created, updated: r.updated, version: r.version, sender: r.sender || null });
  const get = (uid, id) => db.get(`SELECT ${COLS} FROM itin_items WHERE id=? AND user_id=?`, id, uid);
  /* the columns written from a validated item */
  const cols = it => {
    const f = it.from || {}, t = it.to || {};
    return { kind: it.kind, title: it.title || null, provider: it.provider || null, provider_ref: it.providerRef || null, dedupe_key: it.dedupeKey, start_local: it.startLocal, end_local: it.endLocal, start_tz: it.startTz || null, end_tz: it.endTz || null,
      start_utc: it.startUtc, end_utc: it.endUtc, from_name: f.name || null, from_code: f.code || null, from_addr: f.addr || null, from_lat: f.lat ?? null, from_lng: f.lng ?? null,
      to_name: t.name || null, to_code: t.code || null, to_addr: t.addr || null, to_lat: t.lat ?? null, to_lng: t.lng ?? null, details: JSON.stringify(it.details || {}) };
  };
  /* which fields a typed or edited item sets, for fields_src */
  const FIELDS = ['title', 'provider', 'providerRef', 'startLocal', 'endLocal', 'from', 'to', 'details'];
  const typedSrc = (it, prev, at, only) => { const o = { ...(prev || {}) }; for (const k of only || FIELDS) { const v = it[k]; if (v != null && v !== '' && !(typeof v === 'object' && !Object.keys(v).length)) o[k] = { src: 'user', how: 'user', at }; } return o; };
  const bad = (res, v) => json(res, 400, { error: Object.values(v.errors)[0], fields: v.errors });
  const tripOk = v => v === null || (typeof v === 'string' && TRIP.test(v));
  const reasonsFor = (cur, review) => { const r = new Set(cur || []); if (review) r.add('Check details'); return [...r]; };

  /* unfiled bookings are matched again whenever the itinerary is fetched (4.6): a trip added later picks them up */
  async function rematch(u) {
    if (!tripsOf) return;
    const rows = await db.all(`SELECT ${COLS}, (SELECT hint_tag FROM itin_sources WHERE itin_sources.id=itin_items.first_source_id AND itin_sources.user_id=itin_items.user_id) AS hint FROM itin_items WHERE user_id=? AND trip_id IS NULL AND status='active' LIMIT 50`, u.id);
    if (!rows.length) return;
    const trips = await tripsOf(u.id); if (!trips.length) return;
    for (const r of rows) {
      const it = out(r), mt = L.matchTrip(it, trips, { hint: r.hint, mentions }); if (!mt) continue;
      const reasons = it.reasons.filter(x => x !== 'Which trip?'), day = String(it.startLocal || '').slice(0, 10);
      if (!L.inWindow(mt.trip, day) && !reasons.includes('Outside trip dates')) reasons.push('Outside trip dates');
      await db.run('UPDATE itin_items SET trip_id=?, reasons=?, review=?, version=version+1, updated=? WHERE id=? AND user_id=? AND trip_id IS NULL', mt.trip.id, JSON.stringify(reasons), reasons.length ? 1 : 0, now(), r.id, u.id);
    }
  }

  /* what Claude is sent: the text (an email unwrapped, a PDF's text layer) or the one PDF or photo */
  async function claudeInput(kind, what) {
    if (what.text != null) return { text: what.text };
    if (kind === 'eml' || kind === 'email') {
      const M = require('./mime.js'), msg = M.parseMessage(what.data), body = msg.text || (msg.html ? M.htmlToText(msg.html) : '');
      return { text: [msg.subject ? 'Subject: ' + msg.subject : '', (M.unwrapForward(body) || {}).text || body].filter(Boolean).join('\n') };
    }
    if (kind === 'pdf') { const t = pdfText ? await pdfText(what.data) : ''; return t.replace(/\s/g, '').length >= 30 ? { text: t } : { data: what.data, media: 'application/pdf' }; }
    if (kind === 'image') { const media = require('./receipt-reader.js').sniff(what.data); return /^image\/(jpeg|png|webp)$/.test(media) ? { data: what.data, media } : null; }
    return null;
  }
  async function handle(req, res, url, u) {
    const p = url.pathname, m = req.method;
    if (!/^\/api\/itinerary(\/|$)/.test(p)) return false;

    /* list: one trip's items, or all of them; source summaries; how many wait in review */
    if (p === '/api/itinerary' && m === 'GET') {
      const trip = url.searchParams.get('trip');
      if (trip != null && !TRIP.test(trip)) { err(res, 400, 'bad trip'); return true; }
      await rematch(u);
      const rows = trip != null ? await db.all(`SELECT ${COLS} FROM itin_items WHERE user_id=? AND trip_id=? ORDER BY start_local, id`, u.id, trip) : await db.all(`SELECT ${COLS} FROM itin_items WHERE user_id=? ORDER BY start_local, id`, u.id);
      const ids = [...new Set(rows.flatMap(r => [r.source_id, r.first_source_id]).filter(Boolean))];
      const src = trip == null ? await db.all('SELECT id, channel, kind, parser, status, subject, created FROM itin_sources WHERE user_id=? ORDER BY created DESC LIMIT 200', u.id)
        : ids.length ? await db.all(`SELECT id, channel, kind, parser, status, subject, created FROM itin_sources WHERE user_id=? AND id IN (${ids.map(() => '?').join(',')})`, u.id, ...ids) : [];
      json(res, 200, { items: rows.map(out), sources: src, review: rows.filter(r => r.review).length });
      return true;
    }

    /* share links (S6, Gate 5.4): one active link per trip. The token is shown once, when it is made; only its SHA-256 is
       kept. Another user's share id is a 404 */
    if (p === '/api/itinerary/shares' && m === 'GET') {
      const rows = await db.all('SELECT id, trip_id, options, created, expires, views, last_viewed FROM itin_shares WHERE user_id=? AND revoked IS NULL AND expires > ? ORDER BY created DESC', u.id, now());
      json(res, 200, { shares: rows.map(shareOut) }); return true;
    }
    if (p === '/api/itinerary/shares' && m === 'POST') {
      if (await limited('itsh:' + u.id, 30, 3600e3)) { err(res, 429, 'Too many links. Try again in an hour'); return true; }
      const b = await readJson(req, 4e3), tripId = b.tripId;
      if (!tripId || !tripOk(tripId)) { err(res, 400, 'bad trip'); return true; }
      const trip = tripOf ? await tripOf(u.id, tripId) : null; if (!trip) { err(res, 404, 'not found'); return true; }
      const at = now(), cur = await db.get('SELECT id, options, expires FROM itin_shares WHERE user_id=? AND trip_id=? AND revoked IS NULL', u.id, tripId);
      const live = cur && cur.expires > at ? cur : null;
      if (cur && !live) await db.run('UPDATE itin_shares SET revoked=? WHERE id=? AND user_id=?', at, cur.id, u.id); /* an expired link is closed, and a new one made */
      const options = SH.cleanOptions(b.options, live ? parse(live.options, {}) : null);
      const expires = b.expires != null || !live ? SH.expiresAt(String(b.expires == null ? 'trip' : b.expires), trip, at) : live.expires;
      if (live) { await db.run('UPDATE itin_shares SET options=?, expires=? WHERE id=? AND user_id=?', JSON.stringify(options), expires, live.id, u.id); json(res, 200, { share: shareOut(await db.get('SELECT id, trip_id, options, created, expires, views, last_viewed FROM itin_shares WHERE id=?', live.id)), url: null }); return true; }
      const token = SH.newToken(), id = rid(12);
      await db.run('INSERT INTO itin_shares(id,user_id,trip_id,token_hash,options,created,expires,revoked,views,last_viewed) VALUES(?,?,?,?,?,?,?,?,?,?)', id, u.id, tripId, SH.sha(token), JSON.stringify(options), at, expires, null, 0, null);
      json(res, 201, { share: shareOut({ id, trip_id: tripId, options: JSON.stringify(options), created: at, expires, views: 0, last_viewed: null }), url: originOf(req) + '/t/' + token }); return true;
    }
    const shm = p.match(/^\/api\/itinerary\/shares\/([a-f0-9]{24})$/);
    if (shm && m === 'DELETE') {
      const r = await db.run('UPDATE itin_shares SET revoked=? WHERE id=? AND user_id=? AND revoked IS NULL', now(), shm[1], u.id);
      if (!r.changes) { err(res, 404, 'not found'); return true; }
      json(res, 200, { ok: true }); return true;
    }

    /* the addresses a doctor forwards from (S8; spec 5.8 Senders). The account email is always on it. Adding one clears
       "New sender" from the bookings that came from it */
    if (p === '/api/itinerary/senders' && m === 'GET') {
      const rows = await db.all('SELECT email FROM itin_senders WHERE user_id=? ORDER BY created', u.id);
      json(res, 200, { account: String(u.email || '').toLowerCase(), senders: rows.map(r => r.email) }); return true;
    }
    if (p === '/api/itinerary/senders' && m === 'POST') {
      const b = await readJson(req, 2e3), email = String(b.email || '').trim().toLowerCase();
      if (!/^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,}$/i.test(email)) { err(res, 400, 'Check the address'); return true; }
      if ((await db.get('SELECT COUNT(*) n FROM itin_senders WHERE user_id=?', u.id)).n >= 20) { err(res, 409, '20 addresses at most'); return true; }
      await db.run('INSERT INTO itin_senders(user_id,email,created) VALUES(?,?,?) ON CONFLICT DO NOTHING', u.id, email, now());
      const rows = await db.all(`SELECT ${COLS} FROM itin_items WHERE user_id=? AND review=1`, u.id);
      for (const r of rows) if (String(r.sender || '').toLowerCase() === email && parse(r.reasons, []).includes('New sender')) {
        const reasons = parse(r.reasons, []).filter(x => x !== 'New sender');
        await db.run('UPDATE itin_items SET reasons=?, review=?, version=version+1, updated=? WHERE id=? AND user_id=?', JSON.stringify(reasons), reasons.length ? 1 : 0, now(), r.id, u.id);
      }
      json(res, 200, { ok: true }); return true;
    }
    const sm = p.match(/^\/api\/itinerary\/senders\/([^/]{3,260})$/);
    if (sm && m === 'DELETE') { await db.run('DELETE FROM itin_senders WHERE user_id=? AND email=?', u.id, decodeURIComponent(sm[1]).toLowerCase()); json(res, 200, { ok: true }); return true; }

    /* a typed item */
    if (p === '/api/itinerary/items' && m === 'POST') {
      if (await limited('itw:' + u.id, 120, 60e3)) { err(res, 429, 'Too many at once. Try in a minute'); return true; }
      const b = await readJson(req, 20e3), tripId = b.tripId === undefined ? null : b.tripId;
      if (!tripOk(tripId)) { err(res, 400, 'bad trip'); return true; }
      const v = I.validate(b, { now: now(), typed: true }); if (!v.item || Object.keys(v.errors).length) { bad(res, v); return true; }
      const n = await db.get('SELECT COUNT(*) n, SUM(CASE WHEN trip_id=? THEN 1 ELSE 0 END) t FROM itin_items WHERE user_id=?', tripId, u.id);
      if (n.n >= PER_USER || (tripId && (n.t || 0) >= PER_TRIP)) { err(res, 409, `${PER_TRIP} bookings per trip at most`); return true; }
      const id = rid(12), at = now(), c = cols(v.item);
      const row = { id, user_id: u.id, trip_id: tripId, status: 'active', review: v.review ? 1 : 0, reasons: JSON.stringify(reasonsFor([], v.review)), confidence: 'high', ...c,
        fields_src: JSON.stringify(typedSrc(v.item, null, at)), first_source_id: null, source_id: null, history: '[]', hide_shared: b.hideShared ? 1 : 0, receipt_ref: null, created: at, updated: at, version: 1 };
      const k = Object.keys(row);
      await db.run(`INSERT INTO itin_items(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...k.map(x => row[x]));
      json(res, 201, { item: out(await get(u.id, id)), problems: v.problems });
      return true;
    }

    /* import (S3: upload or paste) -> ingest() (lib/itinerary-ingest.js). Limits, spec 5.9 and review r5 decision 5: 3 MB a
       file (it travels as base64 in JSON, so 4 MB of body, under Vercel's limit), pasted text 50,000 characters, 30
       imports an hour, 50 unfiled bookings, 200 a trip. Whatever a file holds, the answer is never an error 500 (fix 2). */
    if (p === '/api/itinerary/import' && m === 'POST') {
      let b; try { b = await readJson(req, 5.5e6); /* the file check below gives the message; Vercel stops bodies over about 4.5 MB first */ } catch (e) { if (e.code === 413) { res.setHeader('Connection', 'close'); err(res, 413, FILE_TOO_LARGE); return true; } throw e; }
      const tripId = b.tripId == null || b.tripId === '' ? null : b.tripId;
      if (!tripOk(tripId)) { err(res, 400, 'bad trip'); return true; }
      let input;
      if (b.text != null) {
        const text = String(b.text); if (text.length > 50000) { err(res, 413, 'Pasted text is over 50,000 characters'); return true; }
        if (!text.trim()) { err(res, 400, 'Paste the booking first'); return true; }
        input = { text };
      } else {
        const data = Buffer.from(String(b.data || ''), 'base64');
        if (!data.length) { err(res, 400, 'No file'); return true; }
        if (data.length > FILE_MAX) { err(res, 413, FILE_TOO_LARGE); return true; }
        input = { name: String(b.name || '').slice(0, 120), type: String(b.type || '').slice(0, 80), data };
      }
      if (await limited('itimp:' + u.id, 30, 3600e3)) { err(res, 429, 'Too many imports. Try again in an hour'); return true; }
      const n = await db.get('SELECT COUNT(*) n, SUM(CASE WHEN trip_id IS NULL THEN 1 ELSE 0 END) unfiled, SUM(CASE WHEN trip_id=? THEN 1 ELSE 0 END) t FROM itin_items WHERE user_id=?', tripId, u.id);
      if (tripId && (n.t || 0) >= PER_TRIP) { err(res, 409, `${PER_TRIP} bookings per trip at most`); return true; }
      if (!tripId && (n.unfiled || 0) >= 50) { err(res, 429, 'Too many bookings without a trip. File or remove some first'); return true; }
      const trip = tripId && tripOf ? await tripOf(u.id, tripId) : null;
      const choice = await readerChoice(u.id);
      let r; try { r = await require('./itinerary-ingest.js').ingest({ db, now, user: u, input, trip: trip || (tripId ? { id: tripId, conf: null } : null), read, trips: !tripId && tripsOf ? await tripsOf(u.id) : null, mentions, keepUnread: choice === 'on' }); }
      catch (e) { console.error('itinerary import failed: ' + String((e && e.code) || (e && e.name) || 'error')); r = { nothing: { kind: 'unknown' } }; } /* never the content in the log */
      if (r.unsupported) { err(res, 415, 'Can\u2019t read this file type'); return true; }
      if (r.unread) { json(res, 200, { duplicate: false, source: null, items: [], unread: r.unread, message: null }); return true; } /* the app asks POST …/sources/:id/read next */
      if (r.nothing) {
        const could = claude && !r.nothing.clinical && !r.nothing.timedOut && ['image', 'pdf', 'text', 'eml'].includes(r.nothing.kind);
        json(res, 200, { duplicate: false, source: null, items: [], message: r.nothing.clinical ? PATIENT_MAIL : r.nothing.kind === 'image' ? 'Photos aren\u2019t read here' : 'No booking found', ...(could && choice == null ? { ask: true } : {}) }); return true;
      }
      const ids = [...(r.itemIds || []), ...(r.linkedIds || [])], rows = ids.length ? await db.all(`SELECT ${COLS} FROM itin_items WHERE user_id=? AND id IN (${ids.map(() => '?').join(',')})`, u.id, ...ids) : [];
      const message = r.duplicate || r.unchanged ? 'Already added' : !rows.length ? 'No booking found' : null;
      json(res, 200, { duplicate: !!r.duplicate, source: r.source, items: rows.map(out), message });
      return true;
    }
    /* Claude reading, opt-in (spec 4.9, S3 dialog, S8 switch; slice 8). Without a client: not available, choice null */
    if (p === '/api/itinerary/reader' && m === 'GET') { json(res, 200, { available: !!claude, choice: await readerChoice(u.id) }); return true; }
    if (p === '/api/itinerary/reader' && m === 'PUT') {
      if (!claude) { err(res, 403, 'not available'); return true; }
      const b = await readJson(req, 1e3); if (!['on', 'off'].includes(b.choice)) { err(res, 400, 'choice: on or off'); return true; }
      await db.run('UPDATE users SET itin_reader=? WHERE id=?', b.choice, u.id);
      if (b.choice === 'off') { /* nothing waits to be read once the doctor says no */
        await db.run("DELETE FROM files WHERE user_id=? AND id IN (SELECT file_id FROM itin_sources WHERE user_id=? AND status='unread')", u.id, u.id);
        await db.run("DELETE FROM itin_sources WHERE user_id=? AND status='unread'", u.id);
      }
      json(res, 200, { available: true, choice: b.choice }); return true;
    }
    const rm = p.match(/^\/api\/itinerary\/sources\/([a-f0-9]{24})\/read$/);
    if (rm && m === 'POST') {
      if (!claude || (await readerChoice(u.id)) !== 'on') { err(res, 403, 'not available'); return true; }
      const b = await readJson(req, 2e3), tripId = b.tripId == null || b.tripId === '' ? null : b.tripId;
      if (!tripOk(tripId)) { err(res, 400, 'bad trip'); return true; }
      const src = await db.get('SELECT id, channel, kind, file_id, status FROM itin_sources WHERE id=? AND user_id=?', rm[1], u.id);
      const f = src && src.file_id ? await db.get('SELECT name, type, data FROM files WHERE id=? AND user_id=?', src.file_id, u.id) : null;
      if (!src || !f) { err(res, 404, 'not found'); return true; }
      if (src.status !== 'unread') { err(res, 409, 'already read'); return true; }
      if (await limited('itimp:' + u.id, 30, 3600e3)) { err(res, 429, 'Too many imports. Try again in an hour'); return true; } /* the same hourly allowance as imports */
      const data = Buffer.from(f.data), forget = async () => { await db.run('DELETE FROM files WHERE id=? AND user_id=?', src.file_id, u.id); await db.run('DELETE FROM itin_sources WHERE id=? AND user_id=?', src.id, u.id); };
      const what = src.channel === 'paste' ? { text: data.toString('utf8') } : { name: f.name, type: f.type, data };
      const trip = tripId && tripOf ? await tripOf(u.id, tripId) : null, country = (trip && trip.conf && (trip.conf.countryCode || I.ccOf(trip.conf.country))) || '';
      /* before anything is sent: the deterministic reader again, and the patient-mail drop (nothing kept) */
      let det; try { det = await (read || require('./itinerary-worker.js').readBounded)(what, { now: now(), country }); } catch (e) { det = { failed: true }; }
      const input = await claudeInput(src.kind, what);
      if ((det && det.clinical) || (input && input.text != null && require('./clinical.js').clinical(input.text))) { await forget(); json(res, 200, { items: [], dropped: true, message: PATIENT_MAIL }); return true; }
      if (!input) { err(res, 415, 'Can\u2019t read this file type'); return true; }
      const r = await CL.readWithClaude(claude, input, { models: claudeModels, log: m2 => console.error(m2) }); /* never the content in the log */
      if (r.status !== 'read') { json(res, 200, { items: [], unread: { id: src.id }, message: 'No booking found' }); return true; } /* refusal, cut off, timeout: stays unread */
      const result = { kind: src.kind, items: r.candidates, offsets: [], meta: {}, parser: 'claude:' + r.model, status: 'parsed' };
      let g; try { g = await require('./itinerary-ingest.js').ingest({ db, now, user: u, input: what, trip: trip || (tripId ? { id: tripId, conf: null } : null), read: async () => result, trips: !tripId && tripsOf ? await tripsOf(u.id) : null, mentions, channel: src.channel, reuse: src }); }
      catch (e) { console.error('itinerary claude ingest failed: ' + String((e && e.code) || (e && e.name) || 'error')); g = { nothing: {} }; }
      if (g.nothing) { await forget(); json(res, 200, { items: [], message: 'No booking found' }); return true; } /* a reading with nothing whole creates nothing and keeps nothing */
      const ids = [...(g.itemIds || []), ...(g.linkedIds || [])], rows = ids.length ? await db.all(`SELECT ${COLS} FROM itin_items WHERE user_id=? AND id IN (${ids.map(() => '?').join(',')})`, u.id, ...ids) : [];
      json(res, 200, { source: g.source, items: rows.map(out), message: rows.length ? null : 'No booking found', model: r.model });
      return true;
    }
    /* the stored original, owner only, always as a download (never rendered: spec 5.8) */
    const fm = p.match(/^\/api\/itinerary\/sources\/([a-f0-9]{24})\/file$/);
    if (fm && m === 'GET') {
      const s0 = await db.get('SELECT file_id FROM itin_sources WHERE id=? AND user_id=?', fm[1], u.id), f = s0 && s0.file_id ? await db.get('SELECT name, type, data FROM files WHERE id=? AND user_id=?', s0.file_id, u.id) : null;
      if (!f) { err(res, 404, 'not found'); return true; }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="' + String(f.name || 'original').replace(/[^\w.\- ]/g, '_') + '"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(Buffer.from(f.data)); return true;
    }

    const mm = p.match(/^\/api\/itinerary\/items\/([^/]+)$/);
    if (mm && (m === 'PATCH' || m === 'DELETE')) {
      const cur = ID.test(mm[1]) ? await get(u.id, mm[1]) : null;
      if (!cur) { err(res, 404, 'not found'); return true; }
      if (m === 'DELETE') {
        await db.tx(async t => {
          await t.run('DELETE FROM itin_items WHERE id=? AND user_id=?', cur.id, u.id);
          /* the stored original goes too, once no other item came from it */
          for (const sid of [...new Set([cur.source_id, cur.first_source_id].filter(Boolean))]) {
            if (await t.get('SELECT 1 FROM itin_items WHERE user_id=? AND (source_id=? OR first_source_id=?) LIMIT 1', u.id, sid, sid)) continue;
            const s = await t.get('SELECT file_id FROM itin_sources WHERE id=? AND user_id=?', sid, u.id);
            if (s && s.file_id) { await t.run('DELETE FROM files WHERE id=? AND user_id=?', s.file_id, u.id); await t.run('UPDATE itin_sources SET file_id=NULL WHERE id=? AND user_id=?', sid, u.id); }
          }
        });
        json(res, 200, { ok: true });
        return true;
      }
      if (await limited('itw:' + u.id, 120, 60e3)) { err(res, 429, 'Too many at once. Try in a minute'); return true; }
      const b = await readJson(req, 20e3);
      if (!Number.isInteger(b.version)) { err(res, 400, 'version required'); return true; }
      if (b.version !== cur.version) { json(res, 409, { error: 'conflict', version: cur.version, item: out(cur) }); return true; }
      const at = now(), set = {}, item = out(cur);
      let problems = {};
      if (b.tripId !== undefined) {
        if (!tripOk(b.tripId)) { err(res, 400, 'bad trip'); return true; }
        /* moving into a trip counts against its limit, as a new item does (review r1, fix 8) */
        if (b.tripId && b.tripId !== cur.trip_id && (await db.get('SELECT COUNT(*) n FROM itin_items WHERE user_id=? AND trip_id=?', u.id, b.tripId)).n >= PER_TRIP) { err(res, 409, `${PER_TRIP} bookings per trip at most`); return true; }
        set.trip_id = b.tripId;
      }
      if (b.hideShared !== undefined) set.hide_shared = b.hideShared ? 1 : 0;
      let reasons = item.reasons, review = cur.review;
      if (b.set && typeof b.set === 'object') {
        /* an edit: the kind stays; places and details merge one level deep, so the form can send only what changed */
        const next = { ...item, ...b.set, kind: item.kind, startTz: b.set.startTz, endTz: b.set.endTz,
          from: b.set.from ? { ...item.from, ...b.set.from } : item.from, to: b.set.to ? { ...item.to, ...b.set.to } : item.to, details: b.set.details ? { ...item.details, ...b.set.details } : item.details };
        if (b.set.startTz === undefined) next.startTz = item.startTz; if (b.set.endTz === undefined) next.endTz = item.endTz;
        const v = I.validate(next, { now: at, typed: true }); if (Object.keys(v.errors).length) { bad(res, v); return true; }
        Object.assign(set, cols(v.item)); problems = v.problems;
        set.fields_src = JSON.stringify(typedSrc(b.set, item.fieldsSrc, at, FIELDS.filter(k => b.set[k] !== undefined)));
        if (v.review) { review = 1; reasons = reasonsFor(reasons, true); }
        else if (!cur.first_source_id) { reasons = reasons.filter(r => r !== 'Check details'); review = reasons.length ? 1 : 0; } /* a typed item: fixed is fixed */
      }
      /* the S5 buttons (4.3): Undo a change, Use email over a typed value, Keep a cancelled booking */
      if (b.undo === true || b.useEmail === true) {
        const r = b.undo ? L.undo(item) : L.useEmail(item); if (!r) { err(res, 409, b.undo ? 'Nothing to undo' : 'Nothing from the email'); return true; }
        const v = I.validate(r.next, { now: at }); if (!v.item || Object.keys(v.errors).length) { bad(res, v); return true; }
        Object.assign(set, cols(v.item)); set.history = JSON.stringify(r.history); reasons = r.reasons; review = reasons.length ? 1 : 0;
        if (r.fields) { const fs = { ...item.fieldsSrc }; for (const k of r.fields) fs[k] = { src: cur.source_id, how: 'email', label: 'Email', at }; set.fields_src = JSON.stringify(fs); }
      }
      if (b.keep === true) { if (cur.status !== 'cancelled') { err(res, 409, 'Not cancelled'); return true; } const r = L.keep(item); set.status = r.status; reasons = r.reasons; review = reasons.length ? 1 : 0; }
      if (b.confirm === true) { review = 0; reasons = []; } /* "Looks right", "Keep change", "Keep mine" */
      set.review = review; set.reasons = JSON.stringify(reasons); set.updated = at;
      const k = Object.keys(set);
      const r = await db.run(`UPDATE itin_items SET ${k.map(x => x + '=?').join(', ')}, version=version+1 WHERE id=? AND user_id=? AND version=?`, ...k.map(x => set[x]), cur.id, u.id, cur.version);
      if (!r.changes) { const now2 = await get(u.id, cur.id); if (!now2) { err(res, 404, 'not found'); return true; } json(res, 409, { error: 'conflict', version: now2.version, item: out(now2) }); return true; }
      json(res, 200, { item: out(await get(u.id, cur.id)), problems });
      return true;
    }
    err(res, 404, 'not found');
    return true;
  }
  return { handle };
}
module.exports = { PATIENT_MAIL, FILE_MAX, FILE_TOO_LARGE, makeItineraryApi };
