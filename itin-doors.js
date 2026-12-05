/* Hoggy itinerary doors, loaded on demand (never in the first load): the Add booking sheet (spec S3: forward, upload,
   paste, type it in) and Needs review (S5: one card per booking waiting, unfiled ones included). It works through the
   small bridge app.js exposes as window.HoggyApp. Everything shown is escaped. */
(function () {
  'use strict';
  const A = window.HoggyApp; if (!A) return;
  const { esc, icon, $ } = A;
  const MAX = 3 * 1024 * 1024, PASTE_MAX = 50000; /* 3 MB: base64 in JSON stays under Vercel's body limit (review r5, decision 5) */
  const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.ics,.pkpass,.eml,application/pdf,image/jpeg,image/png,image/webp,text/calendar,message/rfc822,application/vnd.apple.pkpass';

  /* ---------- S3: Add booking ---------- */
  function addSheet(tripId) {
    const t = A.trip(tripId), signed = A.signedIn(), addr = A.fwdAddr(), tag = t && t.tag;
    const fwd = addr && tag ? addr.replace('@', '+' + tag + '@') : '';
    const row = (title, body, extra = '') => `<li class="it-door${extra}"><h3>${title}</h3>${body}</li>`;
    const signin = `<p class="note">Sign in to import</p><p><button class="btn sm" data-act="signin">Sign in</button></p>`;
    A.openOverlay(`<div class="sheet center it-add" role="dialog" aria-modal="true" aria-label="Add booking"><div>
      <div class="row" style="justify-content:space-between;margin-bottom:8px"><h2>Add booking</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
      <ul class="it-doors">
        ${fwd && signed ? row('Forward an email', `<div class="copybox"><span style="flex:1">${esc(fwd)}</span><button class="icon-btn" data-act="copy" data-v="${esc(fwd)}" aria-label="Copy address">${icon('copy')}</button></div><p class="note">Forward booking emails only.</p><details class="it-senders"><summary>Addresses you forward from</summary><ul id="itSenders" class="it-sender-list"></ul><div class="row"><label class="sr-only" for="itSenderNew">Another address</label><input id="itSenderNew" type="email" autocomplete="email" placeholder="Another address"><button class="btn sm" data-act="it-sender-add">Add</button></div></details>`)
          : row('Email import: coming soon', '', ' off')}
        ${row('Upload a file', signed ? `<label class="btn" for="itUp">${icon('file')} Choose file</label><input id="itUp" class="sr-only" type="file" accept="${ACCEPT}"><p class="note">PDF, photo, calendar file, wallet pass or email (.eml)</p>` : signin)}
        ${row('Paste text', signed ? `<label class="sr-only" for="itPaste">Booking text</label><textarea id="itPaste" rows="5" maxlength="${PASTE_MAX}" placeholder="Paste a booking confirmation"></textarea><p><button class="btn" data-act="it-read">Read</button></p>` : signin)}
        ${row('Type it in', `<button class="btn" data-act="it-type" data-trip="${esc(tripId)}">Type it in</button>`)}
      </ul>
      <div id="itMsg" class="it-msg" role="status" aria-live="polite"></div></div></div>`, true);
    if ($('#itSenders')) senders();
    const up = $('#itUp');
    if (up) up.addEventListener('change', () => { const f = up.files && up.files[0]; if (f) upload(tripId, f); up.value = ''; });
  }
  /* S8: the addresses a doctor forwards from; mail from any other is never filed on its own ("New sender") */
  async function senders() {
    const r = await A.api('/api/itinerary/senders'), ul = $('#itSenders'); if (!ul || r.error) return;
    ul.innerHTML = `<li>${esc(r.account)} <span class="note">(your account)</span></li>` + (r.senders || []).map(e => `<li>${esc(e)} <button class="btn sm ghost" data-act="it-sender-del" data-v="${esc(e)}" aria-label="Remove ${esc(e)}">Remove</button></li>`).join('');
  }
  function say(text, actions) {
    const m = $('#itMsg'); if (!m) return A.toast(text);
    m.innerHTML = `<p>${esc(text)}</p>${actions ? `<p class="row">${actions}</p>` : ''}`;
  }
  const typeBtn = tripId => `<button class="btn sm" data-act="it-type" data-trip="${esc(tripId)}">Type it in</button>`;
  /* a file -> base64 -> POST /api/itinerary/import */
  async function upload(tripId, file) {
    if (!navigator.onLine) return say('Offline');
    if (/\.(heic|heif|docx?|xlsx?|pages|numbers|zip)$/i.test(file.name) || /hei[cf]|msword|officedocument/i.test(file.type)) return say('Can’t read this file type', typeBtn(tripId));
    if (file.size > MAX) return say('File too large (3 MB max)');
    say('Reading…');
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(file); }).catch(() => null);
    if (data == null) return say('Can’t read this file type', typeBtn(tripId));
    const body = { name: file.name, type: file.type, data, tripId };
    return done(tripId, await A.api('/api/itinerary/import', { method: 'POST', body }), body);
  }
  async function paste(tripId) {
    const ta = $('#itPaste'), text = ta ? ta.value : ''; if (!text.trim()) { if (ta) ta.focus(); return; }
    if (text.length > PASTE_MAX) return say('Pasted text is over 50,000 characters');
    say('Reading…');
    const body = { text, tripId };
    return done(tripId, await A.api('/api/itinerary/import', { method: 'POST', body }), body);
  }
  /* the answer: filed -> a toast; waiting -> Needs review for those bookings; nothing -> the line and what to do next */
  async function done(tripId, r, body) {
    if (r.error) return say(r.error === 'offline' ? 'Offline' : r.error, r.status === 415 ? typeBtn(tripId) : '');
    /* slice 8: kept for Claude reading (the doctor said yes): read it now; the answer is handled as any import's */
    if (r.unread && !r.message) { say('Reading with Claude…'); return done(tripId, await A.api('/api/itinerary/sources/' + encodeURIComponent(r.unread.id) + '/read', { method: 'POST', body: { tripId } })); }
    /* slice 8: the first time a file would need Claude (the server has a key, the doctor was never asked): one question */
    if (r.ask && body) return askClaude(tripId, r, body);
    const items = r.items || [];
    if (items.length) A.mergeItems(items);
    if (r.message === 'Already added') { A.closeOverlay(); A.toast('Already added'); return A.render(); }
    if (!items.length) return say(r.message || 'No booking found', typeBtn(tripId)); /* nothing is kept when nothing is found (review r5, fix 7), but for Claude reading (slice 8) */
    const waiting = items.filter(i => i.review);
    A.closeOverlay(); A.render();
    if (!waiting.length) return A.toast(items.length === 1 ? 'Added · ' + A.itemName(items[0]) : `${items.length} bookings added`);
    return reviewSheet(tripId, waiting.map(i => i.id));
  }

  /* "Read with Claude" (spec S3, decision 6): Allow sends this file, and later ones, to Anthropic; Not now keeps the
     usual answer. Changeable under You. Only reached when the server has a key (the import answer says ask). */
  function askClaude(tripId, r, body) {
    const m = $('#itMsg'); if (!m) return say(r.message || 'No booking found', typeBtn(tripId));
    m.innerHTML = `<section class="it-ask" role="group" aria-labelledby="itAskH"><h3 id="itAskH">Read with Claude</h3><p>Sends this file to Anthropic (US).</p><p class="note">It is processed outside Australia, only for the files you choose. You can turn this off under You.</p>
      <p class="row"><button class="btn primary" id="itAskYes">Allow</button><button class="btn" id="itAskNo">Not now</button></p></section>`;
    const choose = async choice => {
      const s2 = await A.api('/api/itinerary/reader', { method: 'PUT', body: { choice } });
      if (s2.error) return say(s2.error === 'offline' ? 'Offline' : s2.error);
      if (choice === 'off') return say(r.message || 'No booking found', typeBtn(tripId));
      say('Reading with Claude…');
      return done(tripId, await A.api('/api/itinerary/import', { method: 'POST', body }));
    };
    $('#itAskYes').addEventListener('click', () => choose('on')); $('#itAskNo').addEventListener('click', () => choose('off'));
    $('#itAskYes').focus();
  }

  /* ---------- S5: Needs review ---------- */
  /* bookings waiting: this trip's, and every one with no trip (so nothing stored is out of sight); or just `only` */
  function reviewSheet(tripId, only) {
    const all = A.items(), list = all.filter(i => only ? only.includes(i.id) : (i.review || (!i.tripId && i.status !== 'cancelled')) && (!tripId || i.tripId === tripId || !i.tripId)).sort((x, y) => String(x.startLocal).localeCompare(String(y.startLocal))); /* in time order */
    const trips = A.trips();
    const field = (k, v) => v ? `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>` : '';
    const card = i => {
      const d = i.details || {}, when = (l, u, z) => !l ? '' : l.length === 10 ? A.dayHead(l) : `${A.dayHead(l.slice(0, 10))} · ${A.clock(l, u, z)}`;
      const rows = i.kind === 'flight' ? [['Flight', A.flightLabel(d.flight)], ['From', A.placeLabel(i.from)], ['Departs', when(i.startLocal, i.startUtc, i.startTz)], ['To', A.placeLabel(i.to)], ['Arrives', when(i.endLocal, i.endUtc, i.endTz)], ['Ref', i.providerRef], ['Passengers', (d.passengers || []).join(', ')]]
        : i.kind === 'stay' ? [['Property', (i.to || {}).name || i.title], ['Address', (i.to || {}).addr], ['Check in', when(i.startLocal)], ['Check out', when(i.endLocal)], ['Ref', i.providerRef]]
        : [['What', i.title || i.provider], ['From', A.placeLabel(i.from)], ['Starts', when(i.startLocal, i.startUtc, i.startTz)], ['Ends', when(i.endLocal, i.endUtc, i.endTz)], ['Ref', i.providerRef]];
      const chips = (i.reasons || []).concat(!i.tripId && !(i.reasons || []).includes('Which trip?') ? ['Which trip?'] : []);
      const src = Object.values(i.fieldsSrc || {})[0];
      return `<li class="it-card" data-id="${esc(i.id)}"><h3>Check this booking</h3><p class="it-card-name">${esc(A.itemName(i))}</p>
        <p class="it-chips">${chips.map(c => `<span class="it-flag">${esc(c)}</span>`).join('')}</p>${A.whyLines(i).map(w => `<p class="it-why">${esc(w)}</p>`).join('')}
        <dl class="ledger it-dl">${rows.map(([k, v]) => field(k, v)).join('')}${src ? `<div><dt>Source</dt><dd>${esc(src.label || 'You')}${i.firstSourceId ? ` · <a class="u" href="/api/itinerary/sources/${esc(i.firstSourceId)}/file" download>Original</a>` : ''}</dd></div>` : ''}</dl>
        ${!i.tripId ? `<div class="field"><label for="itTrip-${esc(i.id)}">Trip</label><select id="itTrip-${esc(i.id)}" data-trippick="${esc(i.id)}"><option value="">Choose a trip</option>${trips.map(t => `<option value="${esc(t.id)}" ${t.id === tripId ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>` : ''}
        <div class="row it-sh-acts">${acts(i, tripId)}</div></li>`;
    };
    A.openOverlay(`<div class="sheet it-sheet it-review" role="dialog" aria-modal="true" aria-label="Needs review"><div class="it-sh">
      <div class="row it-sh-top"><h2>Needs review</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
      ${list.length ? `<ul class="it-cards">${list.map(card).join('')}</ul>` : '<p class="note">Nothing to check</p>'}</div></div>`);
    REVIEW.trip = tripId; REVIEW.only = only || null;
  }
  const REVIEW = { trip: null, only: null };
  /* the buttons for a card (spec S5): a change, a cancellation and a typed value have their own pair; a new sender can be
     added in one tap */
  function acts(i, tripId) {
    const R = i.reasons || [], b = (act, label, cls = '') => `<button class="btn${cls}" data-act="${act}" data-id="${esc(i.id)}"${act === 'it-rv-edit' ? ` data-trip="${esc(i.tripId || tripId || '')}"` : ''}>${label}</button>`;
    const out = R.includes('Cancelled') ? [b('it-rv-remove', 'Remove', ' danger'), b('it-rv-keep', 'Keep', ' primary')]
      : R.includes('Typed by you') ? [b('it-rv-ok', 'Keep mine', ' primary'), b('it-rv-email', 'Use email'), b('it-rv-edit', 'Edit')]
      : R.includes('Changed') ? [b('it-rv-ok', 'Keep change', ' primary'), b('it-rv-undo', 'Undo'), b('it-rv-edit', 'Edit')]
      : [b('it-rv-ok', 'Looks right', ' primary'), b('it-rv-edit', 'Edit'), b('it-rv-no', 'Not mine', ' danger')];
    if (R.includes('New sender') && i.sender) out.push(`<button class="btn" data-act="it-rv-sender" data-id="${esc(i.id)}" data-v="${esc(i.sender)}">Add ${esc(i.sender)}</button>`);
    return out.join('');
  }
  const again = (id, msg) => { A.render(); reviewSheet(REVIEW.trip, REVIEW.only && REVIEW.only.filter(x => x !== id)); A.toast(msg); return true; };
  async function act(a, el) {
    const id = el.dataset.id;
    if (a === 'it-read') { await paste(A.currentTrip()); return true; }
    if (a === 'it-type') { await A.typeIn(el.dataset.trip || A.currentTrip()); return true; }
    if (a === 'it-rv-edit') { await A.edit(id, el.dataset.trip); return true; }
    if (a === 'it-rv-ok') {
      const i = A.item(id); if (!i) return true;
      const pick = document.querySelector(`[data-trippick="${CSS.escape(id)}"]`), tripId = i.tripId || (pick && pick.value) || '';
      if (!tripId) { if (pick) { pick.focus(); pick.setAttribute('aria-invalid', 'true'); } A.toast('Choose a trip'); return true; }
      const r = await A.patch(id, { confirm: true, ...(i.tripId ? {} : { tripId }) }); if (!r.item) return true;
      A.render(); reviewSheet(REVIEW.trip, REVIEW.only && REVIEW.only.filter(x => x !== id)); A.toast('Filed'); return true;
    }
    if (a === 'it-sender-add') { const v = ($('#itSenderNew') || {}).value || ''; const r = await A.api('/api/itinerary/senders', { method: 'POST', body: { email: v } }); if (r.error) { A.toast(r.error === 'offline' ? 'Offline' : r.error); return true; } $('#itSenderNew').value = ''; await senders(); return true; }
    if (a === 'it-sender-del') { await A.api('/api/itinerary/senders/' + encodeURIComponent(el.dataset.v), { method: 'DELETE' }); await senders(); return true; }
    if (a === 'it-rv-undo' || a === 'it-rv-email' || a === 'it-rv-keep') {
      const r = await A.patch(id, a === 'it-rv-undo' ? { undo: true } : a === 'it-rv-email' ? { useEmail: true } : { keep: true }); if (!r.item) return true;
      return again(id, a === 'it-rv-undo' ? 'Change undone' : a === 'it-rv-email' ? 'Email value used' : 'Kept');
    }
    if (a === 'it-rv-remove') { if (!confirm('Remove this cancelled booking?')) return true; if (!(await A.remove(id))) return true; return again(id, 'Removed'); }
    if (a === 'it-rv-sender') {
      const r = await A.api('/api/itinerary/senders', { method: 'POST', body: { email: el.dataset.v } }); if (r.error) { A.toast(r.error === 'offline' ? 'Offline' : r.error); return true; }
      const fresh = await A.api('/api/itinerary'); if (fresh.items) A.mergeItems(fresh.items);
      reviewSheet(REVIEW.trip, REVIEW.only); A.toast('Address added'); return true;
    }
    if (a === 'it-rv-no') {
      if (!confirm('Not mine: remove this booking and the file it came from?')) return true;
      if (!(await A.remove(id))) return true;
      A.render(); reviewSheet(REVIEW.trip, REVIEW.only && REVIEW.only.filter(x => x !== id)); A.toast('Removed'); return true;
    }
    return false;
  }
  window.HoggyDoors = { addSheet, reviewSheet, act };
})();
