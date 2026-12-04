#!/usr/bin/env node
'use strict';
/* Itinerary reading score (docs/pm/itinerary-spec.md 5.1). Reads every fixture in tests/fixtures/itinerary/<group>/ (format:
   tests/fixtures/itinerary/README.md), runs the deterministic reader on it, and prints per fixture and in total: items
   expected and found, critical fields right, and any wrong-and-filed item (filed by itself with a wrong critical field, or
   filed when it should not exist).
     node tools/itinerary-score.js [--dir <folder>] [--json] [--gate]
   --dir   score another folder (real samples: --dir "$HOGGY_CORPUS_DIR"; never committed)
   --json  print the result as JSON instead of the table
   --gate  exit 1 when a 5.1 target is missed (committed corpus: 95% critical, 90% item counts, 0 wrong-and-filed, 0 negatives)
   --safety  with --gate, only the safety lines: 0 wrong-and-filed, 0 negatives with items, no reader errors (the PM's
           round-5 set, tests/fixtures/itinerary-r5, until its 80% held-out target applies at slice 4)
   Always exits 1 on a malformed fixture (no expected.json, no provenance, unknown kind or key). Offline: no network, no key. */
const fs = require('node:fs'), path = require('node:path');

/* critical fields per kind (spec 4.2) and how each is read from an item; shared with the app and the server once
   lib/itinerary.js exists */
let CRITICAL, criticalOf;
try { ({ CRITICAL, criticalOf } = require('../lib/itinerary.js')); } catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND' || !/lib[\\/]itinerary\.js/.test(e.message)) throw e;
  const P = p => p ? (p.code || p.name || null) : null;
  CRITICAL = { flight: ['flight', 'from', 'to', 'start', 'end', 'ref'], stay: ['property', 'checkin', 'checkout', 'ref'], event: ['name', 'start', 'end'],
    car: ['company', 'pickup', 'pickupTime', 'return', 'returnTime', 'ref'], rail: ['operator', 'from', 'to', 'start', 'end'], bus: ['operator', 'from', 'to', 'start', 'end'],
    ferry: ['operator', 'from', 'to', 'start', 'end'], transfer: [], other: [] };
  criticalOf = it => {
    const d = it.details || {}, f = it.from || {}, t = it.to || {};
    switch (it.kind) {
      case 'flight': return { flight: d.flight, from: f.code, to: t.code, start: it.startLocal, end: it.endLocal, ref: it.providerRef };
      case 'stay': return { property: t.name || it.title, checkin: it.startLocal, checkout: it.endLocal, ref: it.providerRef };
      case 'event': return { name: it.title, start: it.startLocal, end: it.endLocal };
      case 'car': return { company: it.provider, pickup: P(f), pickupTime: it.startLocal, return: P(t), returnTime: it.endLocal, ref: it.providerRef };
      case 'rail': case 'bus': case 'ferry': return { operator: it.provider, from: P(f), to: P(t), start: it.startLocal, end: it.endLocal };
      default: return {};
    }
  };
}
/* the reader: lib/itinerary-ingest.js (slice 3 on): each fixture read as an upload on a trip that holds it */
let reader = null;
try { reader = require('../lib/itinerary-ingest.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !/itinerary-ingest/.test(e.message)) throw e; }

const ROOT = path.join(__dirname, '..', 'tests', 'fixtures', 'itinerary');
const EXT = /\.(eml|json|ics|pkpass|pdf|txt|png|jpe?g|webp)$/i;
const TYPES = ['booking', 'negative', 'hostile'];

/* text compares case-insensitively with spaces collapsed; codes and references upper case */
const norm = v => v == null ? null : String(v).normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
const same = (a, b) => a != null && b != null && norm(a) === norm(b);

function listFixtures(dir) {
  const out = [], problems = [];
  if (!fs.existsSync(dir)) return { out, problems: ['no folder ' + dir] };
  for (const g of fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
    const files = fs.readdirSync(path.join(dir, g)).sort();
    const cases = files.filter(f => EXT.test(f) && !f.endsWith('.expected.json'));
    for (const f of cases) {
      const base = f.replace(EXT, ''), exp = path.join(dir, g, base + '.expected.json');
      if (!fs.existsSync(exp)) { problems.push(`${g}/${f}: no ${base}.expected.json`); continue; }
      let e; try { e = JSON.parse(fs.readFileSync(exp, 'utf8')); } catch (x) { problems.push(`${g}/${base}.expected.json: not JSON (${x.message})`); continue; }
      const bad = checkExpected(e); if (bad) { problems.push(`${g}/${base}.expected.json: ${bad}`); continue; }
      out.push({ id: `${g}/${base}`, group: g, file: path.join(dir, g, f), name: f, expected: e });
    }
    for (const f of files.filter(f => f.endsWith('.expected.json'))) if (!cases.some(c => c.replace(EXT, '') + '.expected.json' === f)) problems.push(`${g}/${f}: no fixture beside it`);
  }
  return { out, problems };
}
function checkExpected(e) {
  if (!e || typeof e !== 'object') return 'not an object';
  if (!['synthetic', 'real-redacted'].includes(e.provenance)) return 'provenance must be "synthetic" or "real-redacted"';
  if (!TYPES.includes(e.type)) return 'type must be one of ' + TYPES.join(', ');
  if (!Array.isArray(e.items)) return 'items must be an array';
  if (e.type === 'negative' && e.items.length) return 'a negative expects no items';
  for (const [i, it] of e.items.entries()) {
    if (!it || !CRITICAL[it.kind]) return `items[${i}]: unknown kind ${it && it.kind}`;
    const want = CRITICAL[it.kind], got = Object.keys(it.critical || {});
    const missing = want.filter(k => !got.includes(k)), extra = got.filter(k => !want.includes(k));
    if (missing.length || extra.length) return `items[${i}] (${it.kind}): critical keys ${missing.length ? 'missing ' + missing.join(', ') : ''}${extra.length ? ' unknown ' + extra.join(', ') : ''}`.trim();
  }
  return null;
}

/* pair each expected item with the found item of the same kind that agrees on the most critical fields */
function scoreOne(fx, found) {
  const exp = fx.expected.items, left = found.slice(), rows = [];
  let crit = 0, critOk = 0, wrongFiled = 0;
  for (const e of exp) {
    const keys = CRITICAL[e.kind]; crit += keys.length;
    let best = -1, bestN = -1;
    left.forEach((f, i) => { if (f.kind !== e.kind) return; const c = criticalOf(f), n = keys.filter(k => same(c[k], e.critical[k])).length; if (n > bestN) { best = i; bestN = n; } });
    if (best < 0) { rows.push({ kind: e.kind, matched: false }); continue; }
    const f = left.splice(best, 1)[0], ok = bestN === keys.length;
    critOk += bestN; if (!ok && !f.review) wrongFiled++;
    rows.push({ kind: e.kind, matched: true, ok, review: !!f.review });
  }
  const extra = left.length, extraFiled = left.filter(f => !f.review).length;
  wrongFiled += extraFiled;
  return { id: fx.id, type: fx.expected.type, expected: exp.length, found: found.length, crit, critOk, wrongFiled, extra, countOk: found.length === exp.length, rows };
}

async function run(dir) {
  const { out, problems } = listFixtures(dir), results = [];
  for (const fx of out) {
    let found = [];
    if (reader) { try { found = (await reader.ingestFixture(fs.readFileSync(fx.file), { name: fx.name })).items || []; } catch (e) { found = []; fx.error = e.message; } }
    results.push({ ...scoreOne(fx, found), error: fx.error || null });
  }
  const sum = k => results.reduce((a, r) => a + r[k], 0), crit = sum('crit'), critOk = sum('critOk');
  const totals = {
    fixtures: results.length, expected: sum('expected'), found: sum('found'), critical: crit, criticalOk: critOk,
    criticalPct: crit ? Math.round(critOk / crit * 1000) / 10 : 0,
    countOkPct: results.length ? Math.round(results.filter(r => r.countOk).length / results.length * 1000) / 10 : 0,
    wrongAndFiled: sum('wrongFiled'), negativesWithItems: results.filter(r => r.type === 'negative' && r.found > 0).length, errors: results.filter(r => r.error).length
  };
  const gate = { critical: totals.criticalPct >= 95, counts: totals.countOkPct >= 90, wrongAndFiled: totals.wrongAndFiled === 0, negatives: totals.negativesWithItems === 0, errors: totals.errors === 0 };
  return { reader: reader ? 'lib/itinerary-ingest.js' : 'none yet', dir, problems, results, totals, gate };
}

function table(r) {
  const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
  const w = Math.max(10, ...r.results.map(x => x.id.length)) + 2, L = [];
  L.push(`Itinerary score · reader: ${r.reader} · ${path.relative(process.cwd(), r.dir) || r.dir}`);
  L.push(pad('Fixture', w) + pad('Type', 10) + lpad('Expected', 9) + lpad('Found', 7) + lpad('Critical', 11) + lpad('Wrong+filed', 13) + lpad('Extra', 7));
  for (const x of r.results) L.push(pad(x.id, w) + pad(x.type, 10) + lpad(x.expected, 9) + lpad(x.found, 7) + lpad(`${x.critOk}/${x.crit}`, 11) + lpad(x.wrongFiled, 13) + lpad(x.extra, 7) + (x.error ? '  error: ' + x.error : ''));
  const t = r.totals;
  L.push(pad('Total', w) + pad('', 10) + lpad(t.expected, 9) + lpad(t.found, 7) + lpad(`${t.criticalOk}/${t.critical}`, 11) + lpad(t.wrongAndFiled, 13));
  L.push(`Critical fields right ${t.criticalPct}% (target 95) · item count right ${t.countOkPct}% of fixtures (target 90) · wrong-and-filed ${t.wrongAndFiled} (target 0) · negatives with items ${t.negativesWithItems} (target 0)`);
  for (const p of r.problems) L.push('Problem: ' + p);
  return L.join('\n');
}

if (require.main === module) (async () => {
  const a = process.argv.slice(2), at = a.indexOf('--dir');
  const dir = at >= 0 ? path.resolve(a[at + 1] || '') : ROOT;
  const r = await run(dir);
  console.log(a.includes('--json') ? JSON.stringify(r, null, 2) : table(r));
  const lines = a.includes('--safety') ? ['wrongAndFiled', 'negatives', 'errors'] : Object.keys(r.gate);
  const gateFail = a.includes('--gate') && lines.some(k => !r.gate[k]);
  process.exit(r.problems.length || gateFail ? 1 : 0);
})();
module.exports = { run, table, checkExpected, scoreOne, ROOT };
