/* Hoggy share sheet (spec S6) and the shared-links list under You (S8), loaded on demand. It works through the bridge
   app.js exposes as window.HoggyApp. Everything shown is escaped.
   A link's address is shown when it is made and kept on this device only (the server keeps a hash of it, never the
   link itself); elsewhere the sheet offers a new link instead. */
(function () {
  'use strict';
  const A = window.HoggyApp, HI = window.HoggyItinerary; if (!A) return;
  const { esc, icon, $ } = A;
  const KEY = 'hoggy.share.';
  const urlOf = id => { try { return localStorage.getItem(KEY + id) || ''; } catch (e) { return ''; } };
  const keepUrl = (id, url) => { try { localStorage.setItem(KEY + id, url); } catch (e) { } };
  const dayOf = ms => new Date(ms).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  const yes = (id, label, on, hint) => `<label class="tick" for="${id}"><input id="${id}" type="checkbox" data-opt="${id.replace('sh-', '')}"${on ? ' checked' : ''}> ${esc(label)}${hint ? ` <span class="note">${esc(hint)}</span>` : ''}</label>`;
  let CUR = null; /* { tripId, share } */

  async function load(tripId) { const r = await A.api('/api/itinerary/shares'); return r.error ? null : (r.shares || []).find(s => s.tripId === tripId) || false; }
  /* S6 */
  async function sheet(tripId) {
    const share = await load(tripId); if (share === null) return A.toast('Can’t connect');
    CUR = { tripId, share: share || null };
    const o = (share && share.options) || { refs: false, address: true, fullName: false }, url = share ? urlOf(share.id) : '';
    const opts = `<fieldset class="sh-opts"><legend>What the link shows</legend>${yes('sh-refs', 'Booking references', o.refs)}${yes('sh-address', 'Hotel address', o.address)}${yes('sh-fullName', 'Full name', o.fullName, 'first name only when off')}</fieldset>
      <div class="field"><label for="sh-exp">Expires</label><select id="sh-exp"><option value="trip">14 days after the trip</option><option value="7">In 7 days</option><option value="date">On a date</option></select></div>
      <div class="field" id="sh-datef" hidden><label for="sh-date">Date</label><input id="sh-date" type="date"></div>`;
    const link = !share ? `<p><button class="btn primary" data-act="it-share-make">Create link</button></p><p class="note">Anyone with the link can view.</p>`
      : `${url ? `<div class="copybox"><span style="flex:1;overflow-wrap:anywhere">${esc(url)}</span><button class="icon-btn" data-act="copy" data-v="${esc(url)}" aria-label="Copy link">${icon('copy')}</button></div><p class="row"><button class="btn" data-act="it-share-send">Share…</button></p>`
        : `<p class="note">This link was made on another device. Make a new one to copy it here. The old link will stop working.</p><p><button class="btn" data-act="it-share-new">New link</button></p>`}
        <p class="note">Views: ${esc(share.views)}${share.lastViewed ? ` · last ${esc(dayOf(share.lastViewed))}` : ''} · expires ${esc(dayOf(share.expires))}</p>
        <p><button class="btn danger" data-act="it-share-off">Turn off link</button></p><p class="note">Anyone with the link can view.</p>`;
    A.openOverlay(`<div class="sheet center it-sharesheet" role="dialog" aria-modal="true" aria-label="Share"><div>
      <div class="row" style="justify-content:space-between;margin-bottom:8px"><h2>Share</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
      ${link}${opts}
      <div class="row sh-more"><button class="btn" data-act="it-share-ics">${icon('cal')} Add to calendar</button><button class="btn" data-act="it-share-print">Print or save PDF</button></div>
      <p class="note">Never shared: prices, receipts, ticket numbers, your email, notes, hidden or unchecked bookings.</p></div></div>`, true);
    const exp = $('#sh-exp'); if (exp) exp.addEventListener('change', () => { const f = $('#sh-datef'); if (f) f.hidden = exp.value !== 'date'; if (CUR.share && exp.value !== 'date') save({ expires: exp.value }); });
    const dt = $('#sh-date'); if (dt) dt.addEventListener('change', () => { if (CUR.share && dt.value) save({ expires: dt.value }); });
    for (const box of document.querySelectorAll('.it-sharesheet [data-opt]')) box.addEventListener('change', () => { if (CUR.share) save({ options: { [box.dataset.opt]: box.checked } }); }); /* each toggle changes its own field, on the same link */
  }
  const current = () => ({ refs: !!($('#sh-refs') || {}).checked, address: !!($('#sh-address') || {}).checked, fullName: !!($('#sh-fullName') || {}).checked });
  const expiry = () => { const e = ($('#sh-exp') || {}).value; return e === 'date' ? (($('#sh-date') || {}).value || 'trip') : e || 'trip'; };
  async function save(body) {
    const r = await A.api('/api/itinerary/shares', { method: 'POST', body: { tripId: CUR.tripId, ...body } });
    if (r.error) return A.toast(r.error === 'offline' ? 'Offline' : r.error);
    CUR.share = r.share; A.toast('Link updated');
  }
  async function make() {
    const r = await A.api('/api/itinerary/shares', { method: 'POST', body: { tripId: CUR.tripId, options: current(), expires: expiry() } });
    if (r.error) return A.toast(r.error === 'offline' ? 'Offline' : r.error);
    if (r.url) keepUrl(r.share.id, r.url);
    await sheet(CUR.tripId);
  }
  /* Add to calendar: the trip as a calendar file, made here from the bookings this device holds (references kept: it is
     the doctor's own file) */
  function calendar(tripId) {
    const t = A.trip(tripId); if (!t || !HI) return;
    const items = A.items().filter(i => i.tripId === tripId && i.status !== 'cancelled');
    const blob = new Blob([HI.ics(items, { name: (A.confOf(t) || {}).name || 'Trip', conf: A.confOf(t), refs: true })], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'trip.ics'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  /* S8: every active link, with Turn off */
  /* the overseas-processing line (APP 8; decision 6), in the dialog and under the switch */
  const CLAUDE_LINE = 'Sends the file you choose to Anthropic (US), outside Australia, to read the booking. Off by default; nothing is sent unless you turn it on.';
  async function youPanel() {
    const el = $('#itShares'); if (!el) return;
    const [r, rd] = await Promise.all([A.api('/api/itinerary/shares'), A.api('/api/itinerary/reader')]);
    const list = r.error ? [] : r.shares || [], reader = !rd.error && rd.available; /* the switch shows only when the server has a key (slice 8) */
    el.hidden = !list.length && !reader; if (el.hidden) return;
    const sw = reader ? `<h2>Reading bookings</h2><label class="tick" for="itReader"><input id="itReader" type="checkbox"${rd.choice === 'on' ? ' checked' : ''}> Read with Claude</label><p class="note">${esc(CLAUDE_LINE)}</p>` : '';
    el.innerHTML = sw + (list.length ? `<h2>Shared links</h2><ul class="sh-links">${list.map(s => { const t = A.trip(s.tripId), name = t ? ((A.confOf(t) || {}).name || 'Trip') : 'Trip';
      return `<li><span>${esc(name)}<span class="note"> · ${esc(s.views)} view${s.views === 1 ? '' : 's'} · expires ${esc(dayOf(s.expires))}</span></span><button class="btn sm danger" data-act="it-share-off" data-id="${esc(s.id)}">Turn off</button></li>`; }).join('')}</ul>` : '');
    const box = $('#itReader');
    if (box) box.addEventListener('change', async () => { const r2 = await A.api('/api/itinerary/reader', { method: 'PUT', body: { choice: box.checked ? 'on' : 'off' } }); if (r2.error) { box.checked = !box.checked; return A.toast(r2.error === 'offline' ? 'Offline' : r2.error); } A.toast(box.checked ? 'Claude reading on' : 'Claude reading off'); });
  }
  async function off(id) {
    if (!confirm('Turn off this link? Anyone who has it will no longer see the trip.')) return;
    const r = await A.api('/api/itinerary/shares/' + encodeURIComponent(id), { method: 'DELETE' });
    if (r.error) return A.toast(r.error === 'offline' ? 'Offline' : r.error);
    try { localStorage.removeItem(KEY + id); } catch (e) { }
    A.toast('Link turned off');
  }
  async function act(a, el) {
    if (a === 'it-share') { await sheet(el.dataset.id); return true; }
    if (a === 'it-share-make') { await make(); return true; }
    if (a === 'it-share-new') { if (CUR.share) await A.api('/api/itinerary/shares/' + CUR.share.id, { method: 'DELETE' }); CUR.share = null; await make(); return true; }
    if (a === 'it-share-send') { const url = CUR.share && urlOf(CUR.share.id); if (!url) return true; try { if (navigator.share) await navigator.share({ title: 'My trip', url }); else { await navigator.clipboard.writeText(url); A.toast('Copied'); } } catch (e) { } return true; }
    if (a === 'it-share-off') { const id = el.dataset.id || (CUR && CUR.share && CUR.share.id); if (!id) return true; await off(id); if (el.dataset.id) await youPanel(); else await sheet(CUR.tripId); return true; }
    if (a === 'it-share-ics') { calendar(CUR.tripId); return true; }
    if (a === 'it-share-print') { A.closeOverlay(); setTimeout(() => window.print(), 50); return true; }
    return false;
  }
  window.HoggyShare = { sheet, youPanel, act, calendar };
})();
