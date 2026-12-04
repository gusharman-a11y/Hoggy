'use strict';
/* The itinerary's own first-load cost (spec 6: no more than 40 KB gzipped added before first paint; review r12, fix 9).
   Builds the first load twice, as server.js serves it (index.html; styles.css; the scripts joined into one bundle with
   the stand-alone comment lines taken out by server.js's own stripLineComments), and compresses each part:
   - with:    the working tree;
   - without: the same files with every line the itinerary work wrote taken out, and lib/itinerary.js left out whole.
              git blame decides: a line is the itinerary's when the commit that last wrote it is one of the itinerary's
              own (a subject that starts "Itinerary", or a commit that touches the itinerary's own files; the branch is
              merged through data-combined, so its first-parent line is not the itinerary's alone).
   The difference is the itinerary's cost. A line the itinerary work changed in place counts as its own, so the figure
   leans high, never low. Needs the git history (not a shallow clone).
     node tools/itinerary-weight.js [--json] */
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { execFileSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..'), git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
const gz = b => zlib.gzipSync(b, { level: 9 }).length;
const br = b => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
/* server.js's own comment stripper, read from its source so the two never drift apart (our own file, not input) */
function stripper() {
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8'), m = src.match(/\nfunction stripLineComments\(src\) \{[\s\S]*?\n\}\n/);
  if (!m) throw new Error('stripLineComments not found in server.js');
  return new Function(m[0] + '; return stripLineComments;')();
}
function firstLoad() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  return { css: [...html.matchAll(/<link rel="stylesheet" href="\/?([^"]+\.css)"/g)].map(m => m[1]), js: [...html.matchAll(/<script src="\/?([a-z0-9/._-]+\.js)"><\/script>/g)].map(m => m[1]) };
}
function ownCommits() {
  const list = out => out.split('\n').filter(Boolean);
  const base = git('log', '--format=%H', '-n', '1', '--grep=^Itinerary slice 0').trim(); if (!base) throw new Error('slice 0 not found');
  return new Set([...list(git('log', '--no-merges', '--format=%H', '-i', '--grep=^itinerary', base + '^..HEAD')),
    ...list(git('log', '--no-merges', '--format=%H', base + '^..HEAD', '--', 'lib/itinerary*.js', 'itin-*.js', 'tests/itinerary.test.js', 'tests/e2e/itinerary-trip.js'))]);
}
/* the file as it would be without the itinerary's lines (working-tree lines not yet committed count as the itinerary's) */
function without(f, own) {
  if (f === 'lib/itinerary.js') return '';
  const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n'), keep = [];
  const blame = git('blame', '--line-porcelain', '--contents', path.join(ROOT, f), '--', f).split('\n'); let n = 0;
  for (const l of blame) if (/^[0-9a-f]{40} \d+ \d+/.test(l)) { const sha = l.slice(0, 40); if (!own.has(sha) && !/^0{40}$/.test(sha)) keep.push(lines[n]); n++; }
  return keep.join('\n');
}
function measure() {
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') throw new Error('needs the full history (a shallow clone cannot blame)');
  const own = ownCommits(), strip = stripper(), { css, js } = firstLoad(), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const parts = [
    { part: 'index.html', with: read('index.html'), without: without('index.html', own) },
    ...css.map(f => ({ part: f, with: read(f), without: without(f, own) })),
    { part: `bundle.js (${js.length} scripts)`, with: strip(js.map(read).join('\n;\n')), without: strip(js.map(f => without(f, own)).join('\n;\n')) }
  ].map(p => ({ part: p.part, gzip: { with: gz(p.with), without: gz(p.without) }, brotli: { with: br(p.with), without: br(p.without) } }));
  const tot = (enc, k) => parts.reduce((s, p) => s + p[enc][k], 0);
  const sum = enc => ({ with: tot(enc, 'with'), without: tot(enc, 'without'), itinerary: tot(enc, 'with') - tot(enc, 'without') });
  return { parts, gzip: sum('gzip'), brotli: sum('brotli'), budget: 40 * 1024 };
}
if (require.main === module) {
  const r = measure(), kb = n => (n / 1024).toFixed(1) + ' KB';
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  for (const p of r.parts) console.log(`${p.part.padEnd(26)} gzip ${kb(p.gzip.with).padStart(8)} with, ${kb(p.gzip.without).padStart(8)} without: ${kb(p.gzip.with - p.gzip.without).padStart(7)}   brotli ${kb(p.brotli.with - p.brotli.without)}`);
  console.log(`first load, gzip:   ${kb(r.gzip.with)} with the itinerary, ${kb(r.gzip.without)} without: ${kb(r.gzip.itinerary)}`);
  console.log(`first load, brotli: ${kb(r.brotli.with)} with the itinerary, ${kb(r.brotli.without)} without: ${kb(r.brotli.itinerary)}`);
  console.log(`budget ${kb(r.budget)} gzipped: ${r.gzip.itinerary <= r.budget ? 'within' : 'OVER'}`);
}
module.exports = { measure, firstLoad, ownCommits };
