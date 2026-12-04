'use strict';
/* In-house readers for untrusted mail and archives (itinerary spec A2, Q9: no new dependencies). Nothing here touches the
   network, evaluates content or follows a link. Every reader has hard caps, so a crafted message or archive costs bounded
   time and memory:
   - parseMessage(): RFC 5322 headers (unfolded, RFC 2047 words decoded) and the MIME tree (multipart, base64,
     quoted-printable, utf-8 / latin-1 / windows-1252), with attached message/rfc822 parts parsed in turn (depth 3).
   - htmlToText(): visible text of an HTML part (script and style dropped, entities decoded), plus its JSON-LD blocks.
   - microdata(): schema.org items from itemscope/itemprop markup.
   - unwrapForward(): the original message inside a Gmail, Outlook or Apple Mail inline forward.
   - unzip(): the entries of a small zip (a .pkpass), stored or deflated, 20 entries and 2 MB unpacked at most. */
const zlib = require('node:zlib');

const LIMITS = { jsonDepth: 32, jsonBytes: 200000, bytes: 4 * 1024 * 1024, headerBytes: 256 * 1024, headerLine: 8 * 1024, parts: 50, depth: 3, attachments: 5, zipEntries: 20, zipUnpacked: 2 * 1024 * 1024, text: 200000 };

/* ---------- characters ---------- */
const W1252 = { 0x80: '\u20ac', 0x82: '\u201a', 0x83: '\u0192', 0x84: '\u201e', 0x85: '\u2026', 0x86: '\u2020', 0x87: '\u2021', 0x88: '\u02c6', 0x89: '\u2030', 0x8a: '\u0160', 0x8b: '\u2039', 0x8c: '\u0152', 0x8e: '\u017d',
  0x91: '\u2018', 0x92: '\u2019', 0x93: '\u201c', 0x94: '\u201d', 0x95: '\u2022', 0x96: '\u2013', 0x97: '\u2014', 0x98: '\u02dc', 0x99: '\u2122', 0x9a: '\u0161', 0x9b: '\u203a', 0x9c: '\u0153', 0x9e: '\u017e', 0x9f: '\u0178' };
function decodeBytes(buf, charset) {
  const cs = String(charset || 'utf-8').toLowerCase().replace(/^["']|["']$/g, '');
  if (/^(us-ascii|ascii|iso-8859-1|latin1|l1|windows-1252|cp1252)$/.test(cs)) { let s = ''; for (const b of buf) s += cs.includes('1252') && W1252[b] ? W1252[b] : String.fromCharCode(b); return s; }
  return buf.toString('utf8');
}
function qp(s) { /* quoted-printable -> bytes */
  const out = []; s = s.replace(/=\r?\n/g, '');
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '=' && /^[0-9A-Fa-f]{2}$/.test(s.substr(i + 1, 2))) { out.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; } else out.push(s.charCodeAt(i) & 0xff); }
  return Buffer.from(out);
}
/* =?utf-8?B?...?= and =?iso-8859-1?Q?...?= words in a header */
const words = v => String(v || '').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=(\s+(?==\?))?/g, (m, cs, enc, txt) => {
  try { return decodeBytes(enc.toUpperCase() === 'B' ? Buffer.from(txt, 'base64') : qp(txt.replace(/_/g, ' ')), cs); } catch (e) { return m; }
});

/* ---------- messages ---------- */
function splitHead(raw) {
  const s = raw.toString('latin1'), m = s.search(/\r?\n\r?\n/);
  const head = m < 0 ? s : s.slice(0, m), bodyStart = m < 0 ? s.length : m + (s.slice(m).startsWith('\r\n\r\n') ? 4 : s.slice(m).startsWith('\r\n\n') || s.slice(m).startsWith('\n\r\n') ? 3 : 2);
  return { head: head.slice(0, LIMITS.headerBytes), body: raw.subarray(Math.min(bodyStart, raw.length)) };
}
function headers(head) {
  const h = {}; const lines = head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/);
  for (const l of lines.slice(0, 500)) { if (l.length > LIMITS.headerLine) continue; /* an oversized header line is dropped, the rest still read */ const i = l.indexOf(':'); if (i <= 0) continue; const k = l.slice(0, i).trim().toLowerCase(); if (!/^[a-z0-9-]{1,60}$/.test(k)) continue; const v = l.slice(i + 1).trim(); if (h[k] == null) h[k] = Buffer.from(v, 'latin1').toString('utf8').includes('\ufffd') ? v : Buffer.from(v, 'latin1').toString('utf8'); }
  for (const k of Object.keys(h)) h[k] = words(h[k]).slice(0, 1000);
  return h;
}
/* "text/html; charset=utf-8; name=x" -> { type, params } */
function ctype(v) {
  const [t, ...rest] = String(v || 'text/plain').split(';'), params = {};
  for (const p of rest) { const i = p.indexOf('='); if (i > 0) params[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).trim().replace(/^"|"$/g, ''); }
  return { type: t.trim().toLowerCase() || 'text/plain', params };
}
/* a mail message: it starts with a header line, and a From, Date or Subject header turns up in the header block */
const looksLikeMessage = buf => { const s = buf.subarray(0, LIMITS.headerBytes * 4).toString('latin1'), end = s.search(/\r?\n\r?\n/), h = end < 0 ? s : s.slice(0, end); return /^[\w-]{1,60}:/.test(h) && /^(from|date|subject|message-id|received|return-path|delivered-to):/im.test(h); };

/* A raw message -> { headers, subject, from, date, text, html, attachments: [{ name, type, data }], messages: [nested],
   jsonld: [...] , parts }. Caps: 4 MB in, 50 parts, nested messages 3 deep, 5 attachments kept. */
function parseMessage(raw, depth = 0, state = { parts: 0, attachments: 0 }) {
  raw = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw || ''), 'utf8');
  if (raw.length > LIMITS.bytes) raw = raw.subarray(0, LIMITS.bytes);
  const { head, body } = splitHead(raw), h = headers(head);
  const msg = { headers: h, subject: h.subject || '', from: h.from || '', date: h.date || '', text: '', html: '', attachments: [], messages: [], depth };
  walk(h, body, msg, depth, state);
  return msg;
}
function decodePart(h, body) {
  const enc = String(h['content-transfer-encoding'] || '').toLowerCase().trim();
  if (enc === 'base64') return Buffer.from(body.toString('latin1').replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  if (enc === 'quoted-printable') return qp(body.toString('latin1'));
  return body;
}
function walk(h, body, msg, depth, state) {
  if (++state.parts > LIMITS.parts) return;
  const ct = ctype(h['content-type']), disp = String(h['content-disposition'] || '').toLowerCase();
  if (ct.type.startsWith('multipart/') && ct.params.boundary) {
    const b = '--' + ct.params.boundary, s = body.toString('latin1'), pieces = s.split(b).slice(1);
    for (const piece of pieces) {
      if (piece.startsWith('--')) break;
      const part = Buffer.from(piece.replace(/^\r?\n/, ''), 'latin1'), sp = splitHead(part);
      walk(headers(sp.head), sp.body.subarray(0, Math.max(0, sp.body.length - (sp.body.toString('latin1').endsWith('\r\n') ? 2 : sp.body.toString('latin1').endsWith('\n') ? 1 : 0))), msg, depth, state);
      if (state.parts > LIMITS.parts) break;
    }
    return;
  }
  const data = decodePart(h, body), name = words(ct.params.name || (disp.match(/filename\*?="?([^";]+)"?/) || [])[1] || '');
  if (ct.type === 'message/rfc822' || (/\.eml$/i.test(name) && looksLikeMessage(data))) {
    if (depth + 1 <= LIMITS.depth) msg.messages.push(parseMessage(data, depth + 1, state));
    return;
  }
  if (ct.type === 'text/plain' && !/attachment/.test(disp) && !msg.text) { msg.text = decodeBytes(data, ct.params.charset).slice(0, LIMITS.text); return; }
  if (ct.type === 'text/html' && !/attachment/.test(disp) && !msg.html) { msg.html = decodeBytes(data, ct.params.charset).slice(0, LIMITS.text); return; }
  if (state.attachments >= LIMITS.attachments) return; /* the sixth and later are not read */
  state.attachments++;
  msg.attachments.push({ name: name || 'attachment', type: ct.type, data });
}

/* ---------- HTML ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', rarr: '\u2192', middot: '\u00b7', copy: '\u00a9', reg: '\u00ae', hellip: '\u2026', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d' };
const entities = s => String(s).replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m;
});
/* How deep a JSON text nests, in one pass (strings skipped). A block deeper than LIMITS.jsonDepth is not parsed, so no
   reader recursion can overflow the stack. */
function jsonDepth(s) {
  let d = 0, max = 0, inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (inStr) { if (c === 92) i++; else if (c === 34) inStr = false; continue; }
    if (c === 34) inStr = true; else if (c === 91 || c === 123) { if (++d > max) max = d; if (max > LIMITS.jsonDepth) return max; } else if (c === 93 || c === 125) d--;
  }
  return max;
}
/* JSON.parse with the depth and size caps; null when it is not small, shallow JSON */
function parseJson(s) {
  s = String(s || ''); if (s.length > LIMITS.jsonBytes || jsonDepth(s) > LIMITS.jsonDepth) return null;
  try { return JSON.parse(s); } catch (e) { return null; }
}
/* JSON-LD blocks: parsed as data with JSON.parse (never evaluated); bad, deep or huge ones are skipped. One forward pass
   with indexOf (no backtracking regex), so a page of unclosed <script> tags costs linear time. */
function jsonld(html) {
  const s = String(html || '').slice(0, LIMITS.text), lower = s.toLowerCase(), out = []; let i = 0, n = 0;
  while (out.length < 20 && n++ < 200) {
    const st = lower.indexOf('<script', i); if (st < 0) break;
    const gt = lower.indexOf('>', st); if (gt < 0) break;
    const end = lower.indexOf('</script', gt); if (end < 0) break; /* no closing tag anywhere after: nothing more to read */
    i = end + 8;
    if (gt - st > 1000 || !/\btype\s*=\s*["']?application\/ld\+json/.test(lower.slice(st, gt))) continue;
    const v = parseJson(entities(s.slice(gt + 1, end)).trim());
    if (v && typeof v === 'object') out.push(...(Array.isArray(v) ? v.slice(0, 50) : [v]));
  }
  return out;
}
/* The visible text of an HTML part. A single forward scan: tags found with indexOf; script, style, head and title
   skipped to their closing tag (a missing one is remembered, so it is never searched for twice). */
const SKIP_TAG = /^(script|style|head|title)$/, BLOCK_END = /^(p|div|tr|li|h[1-6]|table|section|blockquote)$/;
const VOID_TAG = /^(br|img|meta|link|input|hr|wbr|col|area|base|source)$/;
/* An element hidden inline is not visible text (review r5b, fix 4): display:none, visibility:hidden, the hidden attribute,
   font-size:0, opacity:0, and white text with no background or a white one. Hiding by a stylesheet class or off-screen
   position is not seen here (docs/pm/raid.md). */
const WHITE = '(?:#fff(?:fff)?|white|rgb\\(\\s*255\\s*,\\s*255\\s*,\\s*255\\s*\\))';
const HIDES = new RegExp(`(?:^|;|")\\s*(?:display\\s*:\\s*none|visibility\\s*:\\s*hidden|font-size\\s*:\\s*0(?:\\.0+)?(?:px|pt|em|rem|%)?\\s*(?:;|"|'|!|$)|opacity\\s*:\\s*0(?:\\.0+)?\\s*(?:;|"|'|!|$))`, 'i');
const WHITE_TEXT = new RegExp(`(?:^|;|"|\\s)color\\s*:\\s*${WHITE}\\s*(?:;|"|'|!|$)`, 'i'), BG = /background(?:-color)?\s*:\s*([^;"']{1,60})/i;
function hiddenTag(attrs) {
  if (/(?:^|\s)hidden(?:\s|=|\/|$)/i.test(attrs) || /aria-hidden\s*=\s*["']?true/i.test(attrs) && /display|visibility/i.test(attrs)) return true;
  const st = (attrs.match(/\bstyle\s*=\s*("([^"]*)"|'([^']*)')/i) || [])[2] || (attrs.match(/\bstyle\s*=\s*'([^']*)'/i) || [])[1] || '';
  if (!st) return false;
  if (HIDES.test(';' + st)) return true;
  if (WHITE_TEXT.test(';' + st)) { const bg = (st.match(BG) || [])[1]; return !bg || new RegExp('^\\s*' + WHITE + '\\s*$', 'i').test(bg.replace(/!important/i, '')); }
  return false;
}
function htmlToText(html) {
  const s = String(html || '').slice(0, LIMITS.text), lower = s.toLowerCase(), noClose = {}, parts = []; let i = 0, hide = null;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { if (!hide) parts.push(s.slice(i)); break; }
    if (!hide) parts.push(s.slice(i, lt));
    const gt = s.indexOf('>', lt + 1);
    if (gt < 0) { parts.push(' '); break; } /* an unclosed tag runs to the end: no text after it */
    const m = /^(\/?)([a-zA-Z][a-zA-Z0-9]{0,15})/.exec(s.slice(lt + 1, Math.min(gt, lt + 20)));
    i = gt + 1;
    if (!m) { if (!hide) parts.push(' '); continue; }
    const name = m[2].toLowerCase();
    /* inside a hidden element: count its own tag name to find where it ends; nothing in it is text */
    if (hide) { if (name === hide.name && !VOID_TAG.test(name)) { if (m[1]) { if (--hide.depth === 0) hide = null; } else if (!/\/\s*$/.test(s.slice(lt, gt))) hide.depth++; } continue; }
    if (!m[1] && !VOID_TAG.test(name) && !SKIP_TAG.test(name) && gt - lt < 2000 && hiddenTag(s.slice(lt + 1 + m[0].length, gt))) { if (!/\/\s*$/.test(s.slice(lt, gt))) hide = { name, depth: 1 }; parts.push(' '); continue; }
    if (!m[1] && SKIP_TAG.test(name)) {
      if (noClose[name]) { parts.push(' '); continue; }
      const end = lower.indexOf('</' + name, i);
      if (end < 0) { noClose[name] = true; parts.push(' '); continue; }
      const e2 = s.indexOf('>', end); i = e2 < 0 ? s.length : e2 + 1; parts.push(' '); continue;
    }
    parts.push(name === 'br' && !m[1] ? '\n' : m[1] && BLOCK_END.test(name) ? '\n' : m[1] && (name === 'td' || name === 'th') ? '\t' : ' ');
  }
  return entities(parts.join(''))
    .replace(/[ \u00a0]{2,}/g, ' ').replace(/[ \u00a0]?\t[ \t\u00a0]*/g, '\t').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/* schema.org microdata: a tag stack, itemscope opens an item, itemprop fills it (content, datetime, href or inner text).
   Tags are found with indexOf, attributes read from at most 2,000 characters, text kept to 500 a property. */
function microdata(html) {
  const s = String(html || '').slice(0, LIMITS.text), out = [], stack = [], VOID = /^(br|img|meta|link|input|hr)$/;
  const attr = (a, n) => { const x = a.match(new RegExp('(?:^|\\s)' + n + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return x ? entities(x[2] ?? x[3] ?? x[4] ?? '') : null; };
  let i = 0, steps = 0;
  while (i < s.length && steps++ < 200000) {
    const lt = s.indexOf('<', i);
    if (lt !== i) { const t = s.slice(i, lt < 0 ? s.length : lt); for (const f of stack) if (f.textFor && f.text.length < 500) f.text += t.slice(0, 500); if (lt < 0) break; i = lt; continue; }
    const gt = s.indexOf('>', lt + 1); if (gt < 0) break;
    const inner = s.slice(lt + 1, Math.min(gt, lt + 2001)), m = /^(\/?)([a-zA-Z][a-zA-Z0-9]{0,15})/.exec(inner); i = gt + 1;
    if (!m) continue;
    const close = m[1] === '/', tag = m[2].toLowerCase(), a = inner.slice(m[0].length);
    if (close) {
      for (let k = stack.length - 1; k >= 0; k--) if (stack[k].tag === tag) {
        const f = stack.splice(k).shift();
        if (f.textFor) f.textFor.obj[f.textFor.prop] = add(f.textFor.obj[f.textFor.prop], entities(f.text).replace(/\s+/g, ' ').trim());
        if (f.item && f.parentProp) f.parentProp.obj[f.parentProp.prop] = add(f.parentProp.obj[f.parentProp.prop], f.item);
        else if (f.item && !f.parentProp && out.length < 50) out.push(f.item);
        break;
      }
      continue;
    }
    const scope = /(?:^|\s)itemscope(?:\s|=|\/|$)/i.test(a), prop = attr(a, 'itemprop'), type = attr(a, 'itemtype');
    let owner = null; for (let k = stack.length - 1; k >= 0; k--) if (stack[k].item) { owner = stack[k]; break; }
    const frame = { tag, text: '', item: null, parentProp: null, textFor: null };
    if (scope) { frame.item = { '@type': type ? type.replace(/^https?:\/\/schema\.org\//i, '') : undefined }; if (prop && owner) frame.parentProp = { obj: owner.item, prop }; }
    else if (prop && owner) {
      const v = attr(a, 'content') ?? attr(a, 'datetime') ?? attr(a, 'href') ?? attr(a, 'src');
      if (v != null) owner.item[prop] = add(owner.item[prop], v); else frame.textFor = { obj: owner.item, prop };
    }
    if (VOID.test(tag) || /\/\s*$/.test(a)) { if (frame.item && !frame.parentProp) { if (out.length < 50) out.push(frame.item); } else if (frame.item) frame.parentProp.obj[frame.parentProp.prop] = add(frame.parentProp.obj[frame.parentProp.prop], frame.item); continue; }
    stack.push(frame);
    if (stack.length > 200) stack.shift();
  }
  return out.filter(x => x && x['@type']);
}
const add = (cur, v) => cur == null ? v : Array.isArray(cur) ? cur.concat([v]) : [cur, v];

/* ---------- inline forwards ---------- */
/* The text of a message forwarded inline -> { from, date, subject, text } of the original, or null. Gmail: "---------- Forwarded
   message ---------", Outlook: "From: … Sent: … To: … Subject:" (after a rule or "Original Message"), Apple Mail: "Begin
   forwarded message:". The last (innermost) forward wins. */
function unwrapForward(text) {
  const t = String(text || '').replace(/\r/g, '');
  const marks = [/(?<!-)-{5,}(?!-)[ \t]*Forwarded message[ \t]*-{5,}/gi, /Begin forwarded message:/gi, /(?<!-)-{3,}(?!-)[ \t]*Original Message[ \t]*-{3,}/gi, /^_{10,}(?!_)[ \t]*$/gm, /^-{2,}(?!-)[ \t]*Forwarded by[^\n]*$/gim];
  let at = -1, len = 0;
  for (const re of marks) for (const m of t.matchAll(re)) if (m.index > at) { at = m.index; len = m[0].length; }
  let rest = at >= 0 ? t.slice(at + len) : t;
  /* the header block of the original: up to 8 "Name: value" lines, blank lines and quote marks allowed */
  const lines = rest.split('\n'), hdr = {}; let i = 0, seen = 0;
  while (i < lines.length && i < 20) {
    const l = lines[i].replace(/^>\s?/, '').replace(/^\*|\*$/g, '').trim();
    if (!l) { i++; if (seen) { if (seen >= 2) break; } continue; }
    const m = l.match(/^\**(From|Sent|Date|To|Cc|Subject|Reply-To)\**:\s*(.*)$/i); if (!m) break;
    hdr[m[1].toLowerCase()] = m[2].trim(); seen++; i++;
  }
  if (at < 0 && seen < 2) return null;
  if (seen < 2) return { from: '', date: '', subject: '', text: rest.trim() };
  return { from: hdr.from || '', date: hdr.date || hdr.sent || '', subject: hdr.subject || '', text: lines.slice(i).map(l => l.replace(/^>\s?/, '')).join('\n').trim() };
}
const emailOf = s => (String(s || '').slice(0, 500).match(/[^\s<>"'@]+@[^\s<>"'@]+\.[a-z]{2,}/i) || [''])[0].toLowerCase();

/* ---------- zip (a .pkpass) ---------- */
/* -> Map(name -> Buffer). Throws on a bad or oversized archive: 20 entries, 2 MB unpacked, each inflate capped before it
   runs (maxOutputLength), so a zip bomb stops at the cap. */
function unzip(buf) {
  if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip');
  let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('no zip directory');
  const n = buf.readUInt16LE(eocd + 10), dirOff = buf.readUInt32LE(eocd + 16);
  if (n > LIMITS.zipEntries) throw new Error('too many entries');
  const out = new Map(); let total = 0, p = dirOff;
  for (let k = 0; k < n; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl); p += 46 + nl + xl + cl;
    if (total + usize > LIMITS.zipUnpacked) throw new Error('archive too large unpacked');
    if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== 0x04034b50) throw new Error('bad zip entry');
    const start = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), raw = buf.subarray(start, start + csize);
    if (name.endsWith('/')) continue;
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = zlib.inflateRawSync(raw, { maxOutputLength: Math.min(LIMITS.zipUnpacked - total, Math.max(usize, 1)) + 1 });
    else throw new Error('unsupported zip method');
    if (data.length > usize || total + data.length > LIMITS.zipUnpacked) throw new Error('archive too large unpacked');
    total += data.length; out.set(name, data);
  }
  return out;
}
/* a small zip writer for tests and fixture building (stored or deflated) */
function zip(files, deflate = true) {
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const locals = [], dir = []; let off = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content), comp = deflate ? zlib.deflateRawSync(data) : data, nb = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(deflate ? 8 : 0, 8); lh.writeUInt32LE(crc(data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(deflate ? 8 : 0, 10); ch.writeUInt32LE(crc(data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, comp); dir.push(ch, nb); off += 30 + nb.length + comp.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(dir.length / 2, 8); e.writeUInt16LE(dir.length / 2, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, d, e]);
}

module.exports = { hiddenTag, LIMITS, jsonDepth, parseJson, parseMessage, looksLikeMessage, htmlToText, jsonld, microdata, unwrapForward, emailOf, unzip, zip, words, decodeBytes, qp, entities };
