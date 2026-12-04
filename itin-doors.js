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
        ${fwd && signed ? row('Forward an email', `<div class="copybox"><span style="flex:1">${esc(fwd)}</span><button class="icon-btn" data-act="copy" data-v="${esc(fwd)}" aria-label="Copy address">${icon('copy')}</button></div><p class="note">Forward booking emails only.</p>`)
          : row('Email import: coming soon', '', ' off')}
        ${row('Upload a file', signed ? `<label class="btn" for="itUp">${icon('file')} Choose file</label><input id="itUp" class="sr-only" type="file" accept="${ACCEPT}"><p class="note">PDF, photo, calendar file, wallet pass or email (.eml)</p>` : signin)}
        ${row('Paste text', signed ? `<label class="sr-only" for="itPaste">Booking text</label><textarea id="itPaste" rows="5" maxlength="${PASTE_MAX}" placeholder="Paste a booking confirmation"></textarea><p><button class="btn" data-act="it-read">Read</button></p>` : signin)}
        ${row('Type it in', `<button class="btn" data-act="it-type" data-trip="${esc(tripId)}">Type it in</button>`)}
      </ul>
      <div id="itMsg" class="it-msg" role="status" aria-live="polite"></div></div></div>`, true);
    const up = $('#itUp');
    if (up) up.addEventListener('change', () => { const f = up.files && up.files[0]; if (f) upload(tripId, f); up.value = ''; });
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
    return done(tripId, await A.api('/api/itinerary/import', { method: 'POST', body: { name: file.name, type: file.type, data, tripId } }));
  }
  async function paste(tripId) {
    const ta = $('#itPaste'), text = ta ? ta.value : ''; if (!text.trim()) { if (ta) ta.focus(); return; }
    if (text.length > PASTE_MAX) return say('Pasted text is over 50,000 characters');
    say('Reading…');
    return done(tripId, await A.api('/api/itinerary/import', { method: 'POST', body: { text, tripId } }));
  }
  /* the answer: filed -> a toast; waiting -> Needs review for those bookings; nothing -> the line and what to do next */
  async function done(tripId, r) {
    if (r.error) return say(r.error === 'offline' ? 'Offline' : r.error, r.status === 415 ? typeBtn(tripId) : '');
    const items = r.items || [];
    if (items.length) A.mergeItems(items);
    if (r.message === 'Already added') { A.closeOverlay(); A.toast('Already added'); return A.render(); }
    if (!items.length) return say(r.message || 'No booking found', typeBtn(tripId)); /* nothing is kept when nothing is found (review r5, fix 7); keeping a file waits for slice 8 */
    const waiting = items.filter(i => i.review);
    A.closeOverlay(); A.render();
    if (!waiting.length) return A.toast(items.length === 1 ? 'Added · ' + A.itemName(items[0]) : `${items.length} bookings added`);
    return reviewSheet(tripId, waiting.map(i => i.id));
  }

  /* ---------- S5: Needs review ---------- */
  /* bookings waiting: this trip's, and every one with no trip (so nothing stored is out of sight); or just `only` */
  function reviewSheet(tripId, only) {
    const all = A.items(), list = all.filter(i => only ? only.includes(i.id) : i.status !== 'cancelled' && (i.review || !i.tripId) && (!tripId || i.tripId === tripId || !i.tripId)).sort((x, y) => String(x.startLocal).localeCompare(String(y.startLocal))); /* in time order */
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
        <div class="row it-sh-acts"><button class="btn primary" data-act="it-rv-ok" data-id="${esc(i.id)}">Looks right</button><button class="btn" data-act="it-rv-edit" data-id="${esc(i.id)}" data-trip="${esc(i.tripId || tripId || '')}">Edit</button><button class="btn danger" data-act="it-rv-no" data-id="${esc(i.id)}">Not mine</button></div></li>`;
    };
    A.openOverlay(`<div class="sheet it-sheet it-review" role="dialog" aria-modal="true" aria-label="Needs review"><div class="it-sh">
      <div class="row it-sh-top"><h2>Needs review</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
      ${list.length ? `<ul class="it-cards">${list.map(card).join('')}</ul>` : '<p class="note">Nothing to check</p>'}</div></div>`);
    REVIEW.trip = tripId; REVIEW.only = only || null;
  }
  const REVIEW = { trip: null, only: null };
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
    if (a === 'it-rv-no') {
      if (!confirm('Not mine: remove this booking and the file it came from?')) return true;
      if (!(await A.remove(id))) return true;
      A.render(); reviewSheet(REVIEW.trip, REVIEW.only && REVIEW.only.filter(x => x !== id)); A.toast('Removed'); return true;
    }
    return false;
  }
  window.HoggyDoors = { addSheet, reviewSheet, act };
})();
