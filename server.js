'use strict';
/* Hoggy backend. Node 22+. Run: node server.js
   Storage: Postgres when DATABASE_URL is set (production: Supabase, schema `hoggy`, see db/postgres/001_init.sql to 003_*.sql),
   otherwise SQLite in HOGGY_DATA (node:sqlite; local dev and tests). Both go through lib/db.js. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const DB = require('./lib/db.js');
const { parseReceipt } = require('./parse.js');
const { pdfText } = require('./lib/pdftext.js');
const { makeIngest, validate: validateConf } = require('./lib/ingest.js');
const { seriesKey, seriesTitle, validKey } = require('./lib/series.js');
const COV = require('./lib/coverage.js');
const RV = require('./lib/reviews.js');
const { makeHospitalApi } = require('./lib/hospital-api.js');
const { makeItineraryApi } = require('./lib/itinerary-api.js');
const READER = require('./lib/receipt-reader.js');
const zlib = require('node:zlib');
const HC = require('./courses.js');
const PAGES = require('./lib/pages.js');
const SW = require('./lib/sw.js');
/* /sw.js changes with every deploy (it is built from index.html as served); never cached by the browser.
   HOGGY_SW=off: a worker that removes itself and its caches, and the page registers none (runbook: docs/pm/runbook.md) */
const SW_OFF = () => process.env.HOGGY_SW === 'off';
const SW_ROUTES = { '/sw.js': (req, res) => send(req, res, 'text/javascript; charset=utf-8', SW.script(indexSource(), { off: SW_OFF() })), '/sw-off': (req, res) => html(req, res, 200, SW.offPage()), '/sw-off.js': (req, res) => send(req, res, 'text/javascript; charset=utf-8', SW.offScript()) };
const LST = require('./lib/listings.js');
const { evidenceProblem, isSiteRoot } = require('./tools/evidence.js');
const { lint } = require('./tools/copy-lint.js');
const ADMIN_KEY = process.env.HOGGY_ADMIN_KEY || '';
const REPORT_MIN_AGE = (process.env.HOGGY_REPORT_MIN_AGE_H === undefined ? 24 : +process.env.HOGGY_REPORT_MIN_AGE_H) * 3600e3;
const ADMINS = new Set(String(process.env.HOGGY_ADMINS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean));
if (ADMINS.size && !ADMIN_KEY) console.warn('HOGGY_ADMINS is set but HOGGY_ADMIN_KEY is not: every admin endpoint stays off until the key is set');

const ON_VERCEL = !!process.env.VERCEL; /* serverless: read-only filesystem except /tmp, instances recycled, always behind Vercel's HTTPS proxy */
const DATABASE_URL = process.env.DATABASE_URL || '';
const PG = !!DATABASE_URL; /* shared, persistent database: several instances may run at once */
const DEMO = (ON_VERCEL && !PG) || process.env.HOGGY_DEMO === '1'; /* "Preview — resets" note only while data lives in /tmp */
const PORT = +process.env.PORT || 8123;
const HOST = process.env.HOST || '127.0.0.1';
const DATA = process.env.HOGGY_DATA || (ON_VERCEL ? '/tmp/hoggy-data' : path.join(__dirname, 'data-store'));
const MAIL_DOMAIN = process.env.HOGGY_MAIL_DOMAIN || 'receipts.hoggy.app';
/* The forwarding address is shown in the app only when HOGGY_MAIL_LIVE=1, which is set once a test email has made the round
   trip (decision D5). Until then the app says "Email import: coming soon" (itinerary spec 5.10 row 1). */
const MAIL_LIVE = process.env.HOGGY_MAIL_LIVE === '1';
const LOOPBACK = !ON_VERCEL && ['127.0.0.1', 'localhost', '::1'].includes(HOST);
const SECURE = process.env.HOGGY_INSECURE_COOKIES !== '1' && !LOOPBACK;
const TRUST_PROXY = ON_VERCEL || process.env.HOGGY_TRUST_PROXY === '1';
const CONF_FILE = path.join(__dirname, 'data', 'conferences.js');
const COURSE_DIR = path.join(__dirname, 'data', 'courses');
if (!PG) fs.mkdirSync(DATA, { recursive: true });

const db = PG
  ? DB.open({ url: DATABASE_URL, schema: process.env.HOGGY_PG_SCHEMA || 'hoggy', max: +process.env.HOGGY_PG_POOL || 3, ca: process.env.HOGGY_PG_CA || undefined })
  : DB.open({ file: path.join(DATA, 'hoggy.db') });

/* inbound-email shared secret: HOGGY_INBOUND_SECRET, else generated once and kept (SQLite: data-store/inbound-secret.txt;
   Postgres: meta.inbound_secret, so every instance agrees). Loaded by init(). */
const secretFile = path.join(DATA, 'inbound-secret.txt');
let INBOUND_SECRET = '';

const SQLITE_SCHEMA = `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, pass TEXT NOT NULL, inbox TEXT UNIQUE NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS state(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, json TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, vendor TEXT, amount REAL, currency TEXT, date TEXT, category TEXT, subject TEXT, sender TEXT, file_id TEXT, file_name TEXT, file_type TEXT, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS conferences(id TEXT PRIMARY KEY, json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'published', source TEXT, updated INTEGER NOT NULL, checked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS candidates(id TEXT PRIMARY KEY, source TEXT, json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ingest_runs(id INTEGER PRIMARY KEY, started INTEGER, finished INTEGER, summary TEXT);
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT, type TEXT, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS date_changes(id INTEGER PRIMARY KEY, conf_id TEXT NOT NULL, patch TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, UNIQUE(conf_id, patch));
CREATE TABLE IF NOT EXISTS review_reports(review_id INTEGER NOT NULL, user_id INTEGER NOT NULL, created INTEGER NOT NULL, weight INTEGER DEFAULT 1, PRIMARY KEY(review_id, user_id));
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rate_hits(key TEXT NOT NULL, t INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rate_hits_key_t ON rate_hits(key, t);
CREATE TABLE IF NOT EXISTS receipt_checks(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, series_key TEXT NOT NULL, edition_year INTEGER NOT NULL, conf_id TEXT NOT NULL, inbox_id TEXT, vendor TEXT, amount REAL, currency TEXT, receipt_date TEXT, subject TEXT, file_name TEXT, file_type TEXT, size INTEGER NOT NULL DEFAULT 0, data BLOB, status TEXT NOT NULL DEFAULT 'pending', note TEXT, created INTEGER NOT NULL, decided INTEGER, decided_by TEXT);
CREATE INDEX IF NOT EXISTS rc_edition ON receipt_checks(user_id, series_key, edition_year);
CREATE TABLE IF NOT EXISTS coverage(id INTEGER PRIMARY KEY, series_key TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('meeting-report','abstract-supplement','society-journal','news')), title TEXT, publication TEXT NOT NULL CHECK (length(trim(publication)) > 0), year INTEGER, url TEXT NOT NULL CHECK (url LIKE 'https://%'), added_by INTEGER REFERENCES users(id) ON DELETE SET NULL, added_on INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', decided INTEGER, decided_by TEXT, UNIQUE(series_key, url));
CREATE INDEX IF NOT EXISTS coverage_series ON coverage(series_key, status);
CREATE TABLE IF NOT EXISTS orgs(id INTEGER PRIMARY KEY, name TEXT NOT NULL CHECK (length(trim(name)) > 0), join_code TEXT NOT NULL UNIQUE CHECK (length(join_code) = 8), claims_email TEXT, default_allowance_cents INTEGER NOT NULL DEFAULT 0 CHECK (default_allowance_cents >= 0), currency TEXT NOT NULL DEFAULT 'AUD', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS memberships(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK (role IN ('doctor','manager','finance','admin')), created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS memberships_org ON memberships(org_id, role);
CREATE TABLE IF NOT EXISTS allowances(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE, year INTEGER NOT NULL, allowance_cents INTEGER NOT NULL CHECK (allowance_cents >= 0), set_by INTEGER REFERENCES users(id) ON DELETE SET NULL, updated INTEGER NOT NULL, PRIMARY KEY(user_id, org_id, year));
CREATE TABLE IF NOT EXISTS approvals(id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, trip_ref TEXT NOT NULL, conf_id TEXT, snapshot TEXT NOT NULL, year INTEGER NOT NULL, estimate_cents INTEGER NOT NULL CHECK (estimate_cents > 0), currency TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')), manager_comment TEXT, decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, decided INTEGER, UNIQUE(org_id, user_id, trip_ref));
CREATE INDEX IF NOT EXISTS approvals_org_status ON approvals(org_id, status);
CREATE INDEX IF NOT EXISTS approvals_user ON approvals(user_id, year);
CREATE TABLE IF NOT EXISTS claims(id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, approval_id INTEGER REFERENCES approvals(id) ON DELETE SET NULL, trip_ref TEXT NOT NULL, conf_id TEXT, snapshot TEXT NOT NULL, year INTEGER NOT NULL, total_cents INTEGER NOT NULL CHECK (total_cents > 0), currency TEXT NOT NULL, receipts INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','paid')), submitted INTEGER NOT NULL, paid INTEGER, paid_by INTEGER REFERENCES users(id) ON DELETE SET NULL, UNIQUE(org_id, user_id, trip_ref));
CREATE INDEX IF NOT EXISTS claims_org_status ON claims(org_id, status);
CREATE INDEX IF NOT EXISTS claims_user ON claims(user_id, year);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, org_id INTEGER REFERENCES orgs(id) ON DELETE CASCADE, kind TEXT NOT NULL, text TEXT NOT NULL, link TEXT, created INTEGER NOT NULL, seen INTEGER);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, created);
CREATE TABLE IF NOT EXISTS submissions(id TEXT PRIMARY KEY, json TEXT NOT NULL, contact_email TEXT NOT NULL CHECK (length(contact_email) BETWEEN 3 AND 254), user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, ip_hash TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')), conf_id TEXT, note TEXT, created INTEGER NOT NULL, decided INTEGER, decided_by TEXT);
CREATE INDEX IF NOT EXISTS submissions_status_created ON submissions(status, created);
CREATE TABLE IF NOT EXISTS listing_reports(id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('conference','course')), ref_id TEXT NOT NULL, reason TEXT NOT NULL CHECK (reason IN ('wrong-date','wrong-city','duplicate','not-relevant','other')), note TEXT, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')), created INTEGER NOT NULL, decided INTEGER, decided_by TEXT);
CREATE INDEX IF NOT EXISTS listing_reports_status_created ON listing_reports(status, created);
CREATE TABLE IF NOT EXISTS itin_sources(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, channel TEXT NOT NULL CHECK (channel IN ('forward','upload','paste','manual')), kind TEXT NOT NULL CHECK (kind IN ('email','eml','ics','pkpass','pdf','image','text')), sender TEXT, sender_domain TEXT, orig_sender TEXT, orig_domain TEXT, subject TEXT CHECK (subject IS NULL OR length(subject) <= 200), msg_date INTEGER, content_hash TEXT NOT NULL, file_id TEXT, hint_tag TEXT, parser TEXT, status TEXT NOT NULL DEFAULT 'parsed' CHECK (status IN ('parsed','no_items','unread','failed')), created INTEGER NOT NULL, purge_after INTEGER, UNIQUE(user_id, content_hash));
CREATE TABLE IF NOT EXISTS itin_items(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, trip_id TEXT, kind TEXT NOT NULL CHECK (kind IN ('flight','stay','event','car','rail','bus','ferry','transfer','other')), status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')), review INTEGER NOT NULL DEFAULT 0 CHECK (review IN (0,1)), reasons TEXT NOT NULL DEFAULT '[]', confidence TEXT NOT NULL DEFAULT 'high' CHECK (confidence IN ('high','medium','low')), title TEXT, provider TEXT, provider_ref TEXT, dedupe_key TEXT, start_local TEXT, end_local TEXT, start_tz TEXT, end_tz TEXT, start_utc INTEGER, end_utc INTEGER, from_name TEXT, from_code TEXT, from_addr TEXT, from_lat REAL, from_lng REAL, to_name TEXT, to_code TEXT, to_addr TEXT, to_lat REAL, to_lng REAL, details TEXT NOT NULL DEFAULT '{}', fields_src TEXT NOT NULL DEFAULT '{}', first_source_id TEXT, source_id TEXT, history TEXT NOT NULL DEFAULT '[]', hide_shared INTEGER NOT NULL DEFAULT 0, receipt_ref TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS itin_items_user_trip ON itin_items(user_id, trip_id);
CREATE INDEX IF NOT EXISTS itin_items_user_dedupe ON itin_items(user_id, dedupe_key);
CREATE TABLE IF NOT EXISTS itin_shares(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, trip_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, options TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, expires INTEGER NOT NULL, revoked INTEGER, views INTEGER NOT NULL DEFAULT 0, last_viewed INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS itin_shares_one_active ON itin_shares(user_id, trip_id) WHERE revoked IS NULL;
CREATE TABLE IF NOT EXISTS itin_senders(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, email TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id, email));`;
/* receipt_checks and coverage: same tables as db/postgres/002_receipt_checks_coverage.sql; orgs to notifications: 003_hospitals.sql;
   submissions and listing_reports: 004_submissions_reports.sql; itin_*: 005_itinerary.sql (users.itin_reader is added below) */
/* legacy (before B36): rows were tied to client-synced trips, so they no longer verify anything; kept only so old SQLite databases open */
const SQLITE_LEGACY = 'CREATE TABLE IF NOT EXISTS proofs(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, conf_id TEXT NOT NULL, receipt_date TEXT, created INTEGER NOT NULL, PRIMARY KEY(user_id, conf_id))';

const sha = v => crypto.createHash('sha256').update(String(v)).digest('hex');
const setMeta = (t, key, value) => t.run('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value);

/* Schema. SQLite: CREATE IF NOT EXISTS plus the old column and review migrations. Postgres: db/postgres/NNN_*.sql (the
   same files you apply by hand), each run only when its hash differs from the one in meta, under an advisory lock so two
   cold starts never run DDL at the same time. */
async function migrate() {
  if (db.kind === 'sqlite') {
    await db.exec(SQLITE_SCHEMA);
    for (const s of ['ALTER TABLE conferences ADD COLUMN seedhash TEXT', 'ALTER TABLE review_reports ADD COLUMN weight INTEGER DEFAULT 1', "ALTER TABLE users ADD COLUMN itin_reader TEXT CHECK (itin_reader IS NULL OR itin_reader IN ('on','off'))"]) { try { await db.exec(s); } catch (e) { /* exists */ } }
    await db.exec(SQLITE_LEGACY);
    return; /* migrateReviews() runs after the seed: it looks up each old review's conference */
  }
  /* every numbered file in db/postgres, in order; each is tracked by its own hash (001: meta.schema_hash, later files:
     meta."schema_hash:NNN") so a new file runs once without re-running the ones before it */
  const files = fs.readdirSync(path.join(__dirname, 'db', 'postgres')).filter(f => /^\d{3}_[\w-]+\.sql$/.test(f)).sort();
  for (const f of files) {
    const sql = fs.readFileSync(path.join(__dirname, 'db', 'postgres', f), 'utf8').replace(/\bhoggy\b/g, db.schema), h = sha(sql), n = f.slice(0, 3), mk = n === '001' ? 'schema_hash' : 'schema_hash:' + n;
    let cur = null; try { cur = await db.get('SELECT value FROM meta WHERE key=?', mk); } catch (e) { /* fresh database: no meta table yet */ }
    if (cur && cur.value === h) continue;
    try {
      await db.tx(async t => { await t.get('SELECT pg_advisory_xact_lock(hashtext(?))', 'hoggy-schema:' + db.schema); await t.exec(sql); await setMeta(t, mk, h); });
      console.log(`postgres schema ${db.schema} is up to date (${f} applied)`);
    } catch (e) {
      /* e.g. tables created by another role: keep serving if the tables are there, the queries will say if not */
      console.error(`postgres schema ${db.schema}: migration failed in ${f} (${e.message}); continuing with the existing schema`);
    }
  }
}

/* ---------- reviews v2: one review per user per conference SERIES per edition year ----------
   Older SQLite databases had one review per user per conference row, with a "verified" flag worked out from client-synced
   trip state (forgeable, B36). They move into the new table once, keeping their ids (so reports stay attached); every
   verified flag is reset; the old table is kept as reviews_v1 so nothing is lost. Postgres starts on the new model. */
const REVIEWS_V2 = `CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, series_key TEXT NOT NULL, edition_year INTEGER NOT NULL, conf_id TEXT, city TEXT,
    rating REAL NOT NULL, content INTEGER, networking INTEGER, venue INTEGER, value INTEGER, cpd INTEGER, text TEXT NOT NULL, author TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL,
    verify TEXT NOT NULL DEFAULT 'none', verified_by TEXT, UNIQUE(user_id, series_key, edition_year));
  CREATE INDEX IF NOT EXISTS rv2_series ON reviews(series_key);
  CREATE TABLE IF NOT EXISTS review_proofs(id TEXT PRIMARY KEY, review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, name TEXT, type TEXT NOT NULL, size INTEGER NOT NULL, data BLOB, status TEXT NOT NULL DEFAULT 'pending', note TEXT, created INTEGER NOT NULL, decided INTEGER, decided_by TEXT);
  CREATE INDEX IF NOT EXISTS rp_review ON review_proofs(review_id);
  CREATE TABLE IF NOT EXISTS attend_receipts(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, series_key TEXT NOT NULL, edition_year INTEGER NOT NULL, conf_id TEXT NOT NULL, inbox_id TEXT, receipt_date TEXT, created INTEGER NOT NULL, PRIMARY KEY(user_id, series_key, edition_year));`;
async function migrateReviews() {
  const cols = (await db.all('PRAGMA table_info(reviews)')).map(c => c.name);
  const legacy = cols.length > 0 && !cols.includes('series_key');
  if (!legacy) return db.exec(REVIEWS_V2);
  await db.tx(async t => { /* one transaction: rename, create and copy all happen or none do */
    t.exec('ALTER TABLE reviews RENAME TO reviews_v1'); t.exec(REVIEWS_V2);
    const old = t.all('PRAGMA table_info(reviews_v1)').map(c => c.name);
    let n = 0, kept = 0;
    for (const r of t.all(`SELECT id,user_id,conf_id,rating,text,author,created${old.includes('dims') ? ',dims' : ''} FROM reviews_v1`)) {
      const row = t.get('SELECT json FROM conferences WHERE id=?', r.conf_id), c = row ? JSON.parse(row.json) : null;
      let d = {}; try { d = JSON.parse(r.dims || '{}') || {}; } catch (e) { }
      const dim = k => { const v = Math.round(+d[k]); return v >= 1 && v <= 5 ? v : null; };
      const key = c ? seriesKey(c) : String(r.conf_id).replace(/-?(19|20)\d{2}$/, ''), year = c ? +c.start.slice(0, 4) : new Date(r.created).getUTCFullYear();
      const res = t.run(`INSERT INTO reviews(id,user_id,series_key,edition_year,conf_id,city,rating,content,networking,venue,value,cpd,text,author,created,updated,verify) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'none') ON CONFLICT DO NOTHING`, r.id, r.user_id, key, year, c ? c.id : r.conf_id, c ? c.city : null, r.rating, dim('content'), dim('networking'), dim('venue'), dim('value'), dim('cpd'), r.text, r.author, r.created, r.created);
      res.changes ? n++ : kept++;
    }
    console.log(`reviews migrated to series model: ${n}${kept ? `, ${kept} same-series duplicates left in reviews_v1` : ''}; verified flags reset`);
  });
}

/* Seed the live conference table from the curated static file. Skipped entirely while the file's hash matches
   meta.conf_seed_hash (no rewrite of every row on each cold start); otherwise new ids are inserted and curated rows whose
   content changed are updated. Live edits (source 'live-edited') are never overwritten. */
async function seedConferences() {
  try {
    const src = fs.readFileSync(CONF_FILE, 'utf8'), fileHash = sha(src);
    const cur = await db.get("SELECT value FROM meta WHERE key='conf_seed_hash'");
    if (cur && cur.value === fileHash) return;
    const ctx = { window: {} }; vm.runInNewContext(src, ctx, { timeout: 3000 });
    /* Inserts and updates go 100 rows per statement: one statement per row meant hundreds of round trips to the database
       (Vercel US to Supabase Sydney), which ran past the 30 s function limit after a big data merge.
       After a deploy several cold starts seed at once. Without coordination the second one waits on the first one's row
       locks, and if the first is killed at the function limit its transaction can hold those locks until the server notices
       the client is gone: every request times out for minutes. So on Postgres one instance seeds (try-lock; the others wait
       and retry, below), the file hash is re-checked under the lock, and short server-side timeouts end an abandoned seed. */
    let busy = false, counts = [0, 0, 0];
    const attempt = () => db.tx(async t => {
      busy = false;
      if (db.kind !== 'sqlite') {
        await t.exec("SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '15s'; SET LOCAL idle_in_transaction_session_timeout = '10s'");
        if (!(await t.get('SELECT pg_try_advisory_xact_lock(hashtext(?)) AS ok', 'hoggy-seed:' + db.schema)).ok) { busy = true; return; }
        const again = await t.get("SELECT value FROM meta WHERE key='conf_seed_hash'");
        if (again && again.value === fileHash) return;
      }
      const have = new Map((await t.all('SELECT id, seedhash, source, status FROM conferences')).map(r => [r.id, r])), t0 = Date.now(), ins = [], upd = [], inFile = new Set();
      for (const c of ctx.window.HOGGY_CONFERENCES) {
        const js = JSON.stringify(c), h = crypto.createHash('sha1').update(js).digest('hex'), row = have.get(c.id); inFile.add(c.id);
        if (!row) ins.push([c.id, js, t0, h]);
        else if (row.source === 'curated' && (row.seedhash !== h || row.status === 'retired')) upd.push([c.id, js, h]);
      }
      /* curated rows that left the file (e.g. a duplicate removed by a fix shard) are retired, never deleted, so reviews and
         trips that point at them keep working; one that comes back in a later file is published again (the update below) */
      const gone = [...have.values()].filter(r => r.source === 'curated' && r.status === 'published' && !inFile.has(r.id)).map(r => r.id);
      for (let i = 0; i < gone.length; i += 500) { const ch = gone.slice(i, i + 500); await t.run(`UPDATE conferences SET status='retired', updated=? WHERE source='curated' AND id IN (${ch.map(() => '?').join(',')})`, t0, ...ch); }
      counts = [ins.length, upd.length, gone.length];
      for (let i = 0; i < ins.length; i += 100) { const ch = ins.slice(i, i + 100); await t.run(`INSERT INTO conferences(id,json,status,source,updated,checked,seedhash) VALUES ${ch.map(() => "(?,?,'published','curated',?,0,?)").join(',')} ON CONFLICT(id) DO NOTHING`, ...ch.flat()); }
      for (let i = 0; i < upd.length; i += 100) {
        const ch = upd.slice(i, i + 100);
        await t.run(`WITH v(id,json,seedhash) AS (VALUES ${ch.map(() => '(?,?,?)').join(',')})
          UPDATE conferences SET json=(SELECT v.json FROM v WHERE v.id=conferences.id), seedhash=(SELECT v.seedhash FROM v WHERE v.id=conferences.id), status=CASE WHEN status='retired' THEN 'published' ELSE status END, updated=?
          WHERE source='curated' AND id IN (SELECT id FROM v)`, ...ch.flat(), t0);
      }
      await setMeta(t, 'conf_seed_hash', fileHash);
    });
    /* while another instance holds the seed lock, wait for it (up to ~20 s) rather than serve a half-seeded table; if that
       instance dies its lock goes with its transaction and this one takes over on the next try */
    for (let i = 0; i < 20; i++) { await attempt(); if (!busy) break; await new Promise(r => setTimeout(r, 1000)); }
    if (busy) console.log('seed: another instance is still seeding; serving meanwhile');
    else if (counts[0] || counts[1] || counts[2]) console.log(`seed: ${counts[0]} new, ${counts[1]} updated conferences${counts[2] ? `, ${counts[2]} retired` : ''}`);
  } catch (e) { console.error('seed failed', e.message); }
}

async function loadInboundSecret() {
  if (process.env.HOGGY_INBOUND_SECRET) return process.env.HOGGY_INBOUND_SECRET;
  if (db.kind === 'sqlite') { try { return fs.readFileSync(secretFile, 'utf8').trim(); } catch (e) { const s = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(secretFile, s, { mode: 0o600 }); return s; } }
  await db.run("INSERT INTO meta(key,value) VALUES('inbound_secret',?) ON CONFLICT(key) DO NOTHING", crypto.randomBytes(24).toString('hex'));
  if (ON_VERCEL) console.warn('HOGGY_INBOUND_SECRET is not set: the inbound-email webhook uses the secret stored in the database (meta.inbound_secret)');
  return (await db.get("SELECT value FROM meta WHERE key='inbound_secret'")).value;
}

/* Startup (schema, seed, inbound secret, local backup) runs once per process or serverless cold start. Requests wait for it;
   if it fails (database unreachable) the next request tries again. */
async function init() {
  await migrate();
  await seedConferences();
  if (db.kind === 'sqlite') await migrateReviews();
  INBOUND_SECRET = await loadInboundSecret();
  if (!ON_VERCEL && db.kind === 'sqlite') { await backup(); setInterval(backup, 6 * 3600e3).unref(); } /* /tmp backups on Vercel would vanish with the instance; Supabase backs up Postgres */
}
let ready = null;
const whenReady = () => ready || (ready = init().then(r => { setTimeout(warmList, 2000).unref(); return r; }) /* after the first requests, never in their way */.catch(e => { ready = null; throw e; }));

const ingest = makeIngest({ db, now: () => Date.now() });
let ingesting = false;
async function runIngest(limit) { if (ingesting) return { busy: true }; ingesting = true; try { await whenReady(); return await ingest.run({ limit }); } catch (e) { console.error('ingest failed', e); return { error: String(e.message) }; } finally { ingesting = false; confCache = null; } }
let confCache = null;
if (process.env.HOGGY_INGEST === '1' && !ON_VERCEL) { /* never on Vercel: no long-lived process to run it */ setTimeout(() => runIngest(60), 30e3).unref(); setInterval(() => runIngest(60), 6 * 3600e3).unref(); console.log('Continuous ingest ON (every 6h)'); }

/* Conference list, cached per process. With a shared database another instance may have changed it, so the cache is
   re-validated (row count and newest `updated`) at most every 10 s. */
async function getConfs() {
  if (confCache && (!PG || now() - confCache.checked < 10e3)) return confCache;
  if (confCache) {
    const s = await db.get("SELECT COUNT(*) n, COALESCE(MAX(updated),0) u FROM conferences WHERE status IN ('published','flagged')");
    if (s.n === confCache.list.length && s.u === confCache.updated) { confCache.checked = now(); return confCache; }
  }
  const rows = await db.all("SELECT id, json, status, updated FROM conferences WHERE status IN ('published','flagged') ORDER BY id");
  const list = rows.map(r => { const c = JSON.parse(r.json); if (r.status === 'flagged') c.flagged = true; return c; }).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  const cc = { updated: rows.reduce((a, r) => Math.max(a, r.updated), 0), list, checked: now() };
  cc.etag = '"' + cc.updated + '-' + cc.list.length + '"';
  return (confCache = cc);
}
/* Courses: read once per process from data/courses/*.json; sessions that have finished are dropped (re-filtered each day).
   x10: ~3,300 sessions (3.9 MB), so GET /api/courses serves the catalogue with per-course counts (summary) and no sessions;
   ?course=<id> serves one course's sessions; ?all=1 everything (tests, offline tools). Bodies are gzipped when the client asks. */
let courseCache = null;
function getCourses() {
  const day = new Date().toISOString().slice(0, 10);
  if (courseCache && courseCache.day === day) return courseCache;
  /* curator notes are taken out here, once: nothing below (API, static files, pages) ever sees them */
  const raw = courseCache ? courseCache.raw : (() => { const r = f => JSON.parse(fs.readFileSync(path.join(COURSE_DIR, f), 'utf8')); const ses = r('sessions.json'); return { cat: HC.publicCatalogue(r('catalogue.json')), ses: { ...ses, sessions: (ses.sessions || []).map(HC.publicSession) } }; })();
  const sessions = (raw.ses.sessions || []).filter(s => s.end >= day).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  const byCourse = new Map(); for (const s of sessions) (byCourse.get(s.courseId) || byCourse.set(s.courseId, []).get(s.courseId)).push(s);
  const pack = obj => { const body = JSON.stringify(obj); return { body, gz: zlib.gzipSync(body), etag: '"' + sha(body).slice(0, 20) + '"' }; };
  const summary = HC.courseSummary(sessions, day), list = pack({ generated: raw.cat.generated, courses: raw.cat.courses, summary, sessionsTotal: sessions.length });
  return (courseCache = { day, raw, list, byCourse, pack, packed: new Map(), all: null, sessions, totals: HC.courseTotals(summary, raw.cat) });
}
function courseBody(cc, id, all) {
  if (all) return cc.all || (cc.all = cc.pack({ generated: cc.raw.cat.generated, courses: cc.raw.cat.courses, sessions: cc.sessions }));
  if (!id) return cc.list;
  if (!cc.packed.has(id)) { if (cc.packed.size > 400) cc.packed.clear(); cc.packed.set(id, cc.pack({ course: id, sessions: cc.byCourse.get(id) || [] })); }
  return cc.packed.get(id);
}
/* improve item 3: ?view=slim is the list the app loads first (stats.js slimConference: what cards, filters and search
   read), packed and compressed once per list version, ETag + no-cache so a change is seen at once and an unchanged list
   costs a 304. ?ids=a,b,c gives the full rows for one conference page or a doctor's trips (at most 60). */
const HSTATS = require('./stats.js'), LANG = require('./lib/lang.js');
/* item 19 (r2b): a row's language when it is not English (its own `lang`, else lib/lang.js from the name); English and
   unknown rows carry nothing, so the list stays the same size for them */
const r2 = x => Math.round(x * 100) / 100; /* coordinates to 2 places (about 1 km) in the list: pays for `lang`; a conference page gets the exact row */
const slimRow = c => { const o = HSTATS.slimConference(c), l = LANG.langOf(c); if (l && l !== 'en') o.lang = l; if (typeof o.lat === 'number') o.lat = r2(o.lat); if (typeof o.lng === 'number') o.lng = r2(o.lng); return o; };
const PART = new Set(['anz', 'rest']);
/* improve r3 item 1 and 5: the AU/NZ part (and the whole list) carry the counts of the whole list, worked out here on the
   counting day (stats.js countDay), so Home can draw its numbers without the rest of the world and every page shows the
   same ones (/about uses listCounts too). The day is in the cache key, so the body (and its ETag) change at midnight. */
function listCounts(cc) { const day = HSTATS.countDay(); if (!cc.counts || cc.counts.day !== day) cc.counts = { day, ...HSTATS.discoverSummary(cc.list, day) }; return cc.counts; }
function slimPack(cc, part) {
  const day = part === 'rest' ? '' : HSTATS.countDay(), key = 'slim:' + part + ':' + day;
  if (!cc[key]) { for (const k of Object.keys(cc)) if (k.startsWith('slim:' + part + ':') && k !== key) delete cc[k];
    const L = part === 'all' ? cc.list : cc.list.filter(c => HSTATS.isANZ(c) === (part === 'anz')); cc[key] = packBody(JSON.stringify({ updated: cc.updated, part, ...(cc.fallback ? { fallback: 'bundled' } : {}), ...(part === 'rest' ? {} : { counts: listCounts(cc) }), conferences: L.map(slimRow) }), 'application/json; charset=utf-8'); }
  return cc[key];
}
/* after start-up: build the two list parts and compress them at the top brotli level off the main thread, so the first
   visitor already gets the small copy (quality 11 takes seconds on the 1.7 MB part; a request never waits for it) */
function warmList() { getConfs().then(cc => { for (const p of ['anz', 'rest']) { const pk = slimPack(cc, p); if (!pk.br11) { pk.br11 = true; zlib.brotliCompress(pk.body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: pk.body.length } }, (e, z) => { if (!e && (!pk.br || z.length < pk.br.length)) pk.br = z; }); } } }).catch(() => { }); }
function confView(req, res, cc, view, ids) {
  const fb = cc.fallback ? { 'X-Hoggy-Fallback': 'bundled' } : {};
  if (ids != null) {
    const want = new Set(String(ids).split(',').map(x => x.trim()).filter(x => /^[a-z0-9-]{1,80}$/.test(x)).slice(0, 60));
    const by = cc.byId || (cc.byId = new Map(cc.list.map(c => [c.id, c])));
    return json(res, 200, { conferences: [...want].map(id => by.get(id)).filter(Boolean) }, fb);
  }
  /* part=anz: the Australian and NZ rows (about 15 KB, so Home's first shelf draws early); part=rest: every other row.
     The two parts are the list split, never a row twice; no part: the whole list */
  return sendPacked(req, res, slimPack(cc, PART.has(req.part) ? req.part : 'all'), 'no-cache', { ...fb, ...(cc.fallback ? {} : { 'Vercel-CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=600' }) }); /* r4: the edge keeps the list a minute */
}
/* The conference list bundled with the deploy (data/conferences.js): served when the database cannot answer, so the app's
   public pages keep working. Organiser listings approved at the admin desk live only in the database and are missing then. */
let BUNDLED_CC = null;
function bundledConfs(res, req, url) {
  const v = url && url.searchParams.get('view'), ids = url && url.searchParams.get('ids'); if (req && url) req.part = url.searchParams.get('part');
  if (req && (v === 'slim' || ids != null)) return confView(req, res, BUNDLED_CC || (BUNDLED_CC = { list: PAGES.bundledConfs(), updated: 0, fallback: true }), v, ids);
  return json(res, 200, { updated: 0, fallback: 'bundled', conferences: PAGES.bundledConfs() }, { 'X-Hoggy-Fallback': 'bundled' }); }
/* country code -> { name, region }, from the bundled list (one spelling per country) */
let COUNTRIES = null;
const countries = () => COUNTRIES || (COUNTRIES = LST.countryMap(PAGES.bundledConfs()));
/* a listing's name for reports: a conference row (bundled or in the database) or a course in the catalogue */
async function listingName(kind, id) {
  if (kind === 'course') { const c = PAGES.bundle().courseById.get(id); return c ? c.name : null; }
  const c = PAGES.bundle().byId.get(id); if (c) return c.name;
  try { const r = await db.get("SELECT json FROM conferences WHERE id=? AND status IN ('published','flagged')", id); return r ? JSON.parse(r.json).name : null; } catch (e) { return null; }
}
/* series index, rebuilt with the conference cache: key -> editions [{id, year, city, start, end, name}], conference id -> key */
async function seriesIdx() {
  const cc = await getConfs(); if (cc.series) return cc.series;
  const by = new Map(), ofConf = new Map();
  for (const c of cc.list) { const k = seriesKey(c); ofConf.set(c.id, k); (by.get(k) || by.set(k, []).get(k)).push({ id: c.id, year: +c.start.slice(0, 4), city: c.city, country: c.country, specialty: c.specialty, start: c.start, end: c.end, name: c.name }); }
  return (cc.series = { by, ofConf });
}
const seriesName = (idx, key) => { const e = (idx.by.get(key) || []).slice().sort((a, b) => b.start.localeCompare(a.start))[0]; return e ? e.name : key; };

/* ---------- helpers ---------- */
const rid = (n = 12) => crypto.randomBytes(n).toString('hex');
const now = () => Date.now();
const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, (e, k) => e ? rej(e) : res(k)));
async function hashPw(pw) { const salt = crypto.randomBytes(16); const h = await scrypt(pw, salt); return salt.toString('hex') + ':' + h.toString('hex'); }
async function checkPw(pw, stored) { const [s, h] = String(stored).split(':'); if (!s || !h) return false; const x = await scrypt(pw, Buffer.from(s, 'hex')); const y = Buffer.from(h, 'hex'); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const DUMMY = hashPw('dummy-password-for-timing');
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(e) && e.length <= 254;
const magicOk = (t, d) => t === 'application/pdf' ? d.subarray(0, 5).toString('latin1') === '%PDF-' : t === 'image/png' ? d.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) : t === 'image/jpeg' ? d[0] === 0xff && d[1] === 0xd8 : t === 'image/webp' ? d.subarray(0, 4).toString('latin1') === 'RIFF' && d.subarray(8, 12).toString('latin1') === 'WEBP' : false;
const ALLOWED_FILES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
const PROOF_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg']), PROOF_MAX = 5e6, REVIEW_MAX = 600;
const PW_MIN = 10;
/* "Snap receipt" reader: Claude only when ANTHROPIC_API_KEY is set (RECEIPT_MODEL picks the model); see lib/receipt-reader.js */
const READ_CLIENT = READER.clientFromEnv(process.env), READ_MODEL = process.env.RECEIPT_MODEL || READER.DEFAULT_MODEL;
const READ_PER_HOUR = Math.max(1, +process.env.HOGGY_READ_PER_HOUR || 30);
if (READ_CLIENT && READ_CLIENT.fake) console.warn('HOGGY_FAKE_READER=1: receipt photos are "read" by a test fixture, not by Claude');

/* Rate limits live in the database (rate_hits), so every serverless instance counts the same attempts. Keys are hashed:
   the table never holds an email or IP. Rows older than an hour (the longest window) are cleared by housekeeping. */
const rkey = k => sha(k).slice(0, 32);
const countHits = async (k, windowMs) => (await db.get('SELECT COUNT(*) n FROM rate_hits WHERE key=? AND t>?', k, now() - windowMs)).n;
async function limited(key, max, windowMs) { const k = rkey(key); if ((await countHits(k, windowMs)) >= max) return true; /* over the limit: refuse without adding rows */ await db.run('INSERT INTO rate_hits(key,t) VALUES(?,?)', k, now()); return false; }
const tooMany = async (key, max, windowMs) => (await countHits(rkey(key), windowMs)) >= max;
const hit = key => db.run('INSERT INTO rate_hits(key,t) VALUES(?,?)', rkey(key), now());
const clientIp = req => TRUST_PROXY ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || '' : req.socket.remoteAddress || '';
/* public scores, cached per process; with a shared database other instances' new reviews show within 15 s */
let ratingsCache = null;
const RATINGS_TTL = PG ? 15e3 : 60e3;
/* scores per series (shared by /api/ratings and /api/top-rated); the ranking is derived from the same cache entry */
async function getRatings() {
  if (!ratingsCache || now() - ratingsCache.t > RATINGS_TTL) {
    const by = {};
    for (const r of await db.all(`SELECT series_key, user_id, verify, rating, content, networking, venue, value, cpd FROM reviews WHERE ${VISIBLE}`)) (by[r.series_key] || (by[r.series_key] = [])).push(r);
    ratingsCache = { t: now(), v: Object.fromEntries(Object.entries(by).map(([k, rows]) => [k, RV.scoreOf(rows)])) };
  }
  return ratingsCache;
}
/* a series' card details: the next upcoming edition (else the latest), its title without the year, its specialty */
function seriesMeta(idx, key) {
  const eds = idx.by.get(key); if (!eds || !eds.length) return null;
  const day = new Date().toISOString().slice(0, 10), up = eds.filter(e => e.end >= day).sort((a, b) => a.start.localeCompare(b.start))[0];
  const e = up || eds.slice().sort((a, b) => b.start.localeCompare(a.start))[0];
  return { title: seriesTitle({ name: e.name }), confId: e.id, specialty: e.specialty || '', city: e.city || '', country: e.country || '', start: e.start, upcoming: !!up };
}
/* a review counts unless 3 reports from accounts older than HOGGY_REPORT_MIN_AGE_H hide it */
const VISIBLE = '(SELECT COUNT(*) FROM review_reports x WHERE x.weight=1 AND x.review_id=reviews.id) < 3';
/* what anyone may see about a review; the verification state comes only from the server's own records */
function pubReview(r, me) {
  const mine = !!me && me.id === r.user_id;
  const o = { id: r.id, seriesKey: r.series_key, editionYear: r.edition_year, city: r.city || '', confId: r.conf_id || null, rating: r.rating, ratings: Object.fromEntries(DIMS.map(k => [k, r[k] ?? null])), text: r.text, author: r.author, created: r.created, updated: r.updated, verified: r.verify === 'verified', mine };
  if (mine) { o.verify = r.verify; o.proof = r.proof || null; }
  return o;
}
const DIMS = RV.DIMS;
const HOSP = makeHospitalApi({ db, now: () => now(), clean: (v, n) => clean(v, n), emailOk: e => emailOk(e), limited: (k, n, w) => limited(k, n, w), readJson: (r, l) => readJson(r, l), json: (r, c, o) => json(r, c, o), err: (r, c, msg) => err(r, c, msg), getConfs: () => getConfs(), isUnique: DB.isUnique });
/* a doctor's trip as the itinerary needs it: id, plan and the conference (a course trip carries its event) */
/* a user's trips (client state) with their conference: dates, city and coordinates, for filing and trip matching (4.6) */
async function tripsOf(uid) {
  const st = await db.get('SELECT json FROM state WHERE user_id=?', uid); if (!st) return [];
  let trips = []; try { trips = JSON.parse(st.json).trips || []; } catch (e) { return []; }
  let list = []; try { list = (await getConfs()).list; } catch (e) { }
  return trips.filter(t => t && t.id && t.status !== 'deleted').slice(0, 200).map(t => {
    let conf = list.find(c => c.id === t.confId) || null;
    if (!conf && t.event && t.event.start) conf = { id: t.confId, name: t.event.name, start: t.event.start, end: t.event.end || t.event.start, city: t.event.city, country: t.event.country, countryCode: t.event.countryCode };
    return { id: t.id, plan: t.plan || {}, tag: t.tag || null, conf: conf && { id: conf.id, name: conf.name, start: conf.start, end: conf.end, city: conf.city, country: conf.country, countryCode: conf.countryCode, lat: conf.lat ?? null, lng: conf.lng ?? null } };
  });
}
async function tripOf(uid, tripId) { return (await tripsOf(uid)).find(t => t.id === tripId) || null; }
const ITIN = makeItineraryApi({ db, now: () => now(), rid: n => rid(n), readJson: (r, l) => readJson(r, l), json: (r, c, o) => json(r, c, o), err: (r, c, msg) => err(r, c, msg), limited: (k, n, w) => limited(k, n, w), tripOf, tripsOf, mentions: RV.mentions });
/* housekeeping: every 10 minutes per process, and on the first request after that on a serverless instance */
let lastHk = 0;
async function housekeep() {
  lastHk = now(); const t = now(), old = t - 30 * 864e5;
  try {
    await db.run('DELETE FROM sessions WHERE expires < ?', t);
    await db.run('DELETE FROM rate_hits WHERE t < ?', t - 3600e3);
    await db.run('DELETE FROM files WHERE id IN (SELECT file_id FROM inbox WHERE created < ? AND file_id IS NOT NULL)', old);
    await db.run('DELETE FROM inbox WHERE created < ?', old);
    await db.run('DELETE FROM notifications WHERE created < ?', t - 120 * 864e5);
  } catch (e) { console.error('housekeeping failed', e.message); }
}
setInterval(() => { if (ready) housekeep(); }, 600e3).unref();

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'self' about:; frame-ancestors 'none'";
function secHeaders(res) { res.setHeader('Content-Security-Policy', CSP); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY'); }
function json(res, code, obj, extra = {}) { const b = JSON.stringify(obj); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }); res.end(b); }
const err = (res, code, msg) => json(res, code, { error: msg });
function readBody(req, limit) { return new Promise((res, rej) => { let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > limit) { rej(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => res(Buffer.concat(c))); req.on('error', rej); }); }
async function readJson(req, limit) { const b = await readBody(req, limit); try { const v = JSON.parse(b.toString('utf8') || '{}'); if (v === null || typeof v !== 'object') throw 0; return v; } catch (e) { throw Object.assign(new Error('bad json'), { code: 400 }); } }

function cookies(req) { const o = {}; String(req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) { const v = p.slice(i + 1).trim(); try { o[p.slice(0, i).trim()] = decodeURIComponent(v); } catch (e) { o[p.slice(0, i).trim()] = v; } } }); return o; }
async function setSession(res, uid) { const sid = rid(24), exp = now() + 30 * 864e5; await db.run('INSERT INTO sessions(sid,user_id,expires) VALUES(?,?,?)', sha(sid), uid, exp); res.setHeader('Set-Cookie', `hoggy_sid=${sid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${SECURE ? '; Secure' : ''}`); }
async function userOf(req) { const sid = cookies(req).hoggy_sid; if (!sid) return null; const r = await db.get('SELECT u.id,u.email,u.name,u.inbox,s.expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.sid=?', sha(sid)); if (!r || r.expires < now()) return null; return r; }
/* the forwarding address only while mail is live: an address on a domain Hoggy may not control is never handed out */
const pub = u => ({ id: u.id, email: u.email, name: u.name, inbox: MAIL_LIVE ? `${u.inbox}@${MAIL_DOMAIN}` : null, admin: ADMINS.has(String(u.email).toLowerCase()) });
const MSG = {
  email: 'Enter a valid email address.',
  pwLen: `Use at least ${PW_MIN} characters for your password.`,
  taken: 'That email is already registered.',
  wrong: 'Wrong email or password.',
  regLimit: 'Too many sign-ups from this network. Try again in an hour.',
  loginLimit: 'Too many sign-in attempts. Wait 15 minutes, then try again.',
  pwBad: 'That password is not right, so the account was not deleted.',
};

/* ---------- API ---------- */
async function api(req, res, url) {
  const p = url.pathname, m = req.method, ip = clientIp(req);

  /* inbound email: authenticated by shared secret, not by cookie */
  if (p === '/api/inbound/email' && m === 'POST') {
    if (await limited('inb', 120, 60e3)) return err(res, 429, 'slow down');
    const given = String(req.headers['x-hoggy-secret'] || (/^Basic /i.test(req.headers.authorization || '') ? Buffer.from(req.headers.authorization.slice(6), 'base64').toString().split(':').pop() : ''));
    const a = Buffer.from(given), b = Buffer.from(INBOUND_SECRET);
    if (!b.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return err(res, 401, 'bad secret');
    const body = await readJson(req, 12e6);
    return await inbound(res, body);
  }

  /* CSRF: mutating calls must be JSON-ish with a custom header (cannot be sent cross-site without CORS preflight, which we never allow) */
  if (m !== 'GET' && m !== 'HEAD' && req.headers['x-requested-with'] !== 'hoggy') return err(res, 403, 'missing header');

  if (p === '/api/register' && m === 'POST') {
    if (await limited('reg:' + ip, 10, 3600e3)) return err(res, 429, MSG.regLimit);
    const b = await readJson(req, 4e3), email = clean(b.email, 254).toLowerCase(), pw = String(b.password || ''), name = clean(b.name, 80);
    if (!emailOk(email)) return err(res, 400, MSG.email);
    if (pw.length < PW_MIN || pw.length > 200) return err(res, 400, pw.length > 200 ? 'Use at most 200 characters for your password.' : MSG.pwLen);
    if (await db.get('SELECT 1 FROM users WHERE email=?', email)) return err(res, 409, MSG.taken);
    const inbox = 'dr-' + crypto.randomBytes(10).toString('hex');
    let r;
    try { r = await db.get('INSERT INTO users(email,name,pass,inbox,created) VALUES(?,?,?,?,?) RETURNING id', email, name, await hashPw(pw), inbox, now()); } catch (e) { if (DB.isUnique(e)) return err(res, 409, MSG.taken); throw e; }
    await setSession(res, r.id);
    return json(res, 201, { user: pub({ id: r.id, email, name, inbox }) });
  }
  if (p === '/api/login' && m === 'POST') {
    const b = await readJson(req, 4e3), email = clean(b.email, 254).toLowerCase(), u = await db.get('SELECT * FROM users WHERE email=?', email);
    if ((await tooMany('login:' + ip, 20, 900e3)) || (await tooMany('loginE:' + email, 10, 900e3))) return err(res, 429, MSG.loginLimit);
    const ok = await checkPw(String(b.password || ''), u ? u.pass : await DUMMY);
    if (!u || !ok) { await hit('login:' + ip); await hit('loginE:' + email); return err(res, 401, MSG.wrong); }
    await setSession(res, u.id);
    return json(res, 200, { user: pub(u) });
  }
  if (p === '/api/logout' && m === 'POST') { const sid = cookies(req).hoggy_sid; if (sid) await db.run('DELETE FROM sessions WHERE sid=?', sha(sid)); res.setHeader('Set-Cookie', 'hoggy_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return json(res, 200, { ok: true }); }

  if (p === '/api/conferences' && m === 'GET') {
    const view = url.searchParams.get('view'), ids = url.searchParams.get('ids'); req.part = url.searchParams.get('part');
    let cc; try { cc = await getConfs(); } catch (e) { console.error('conference list from the database failed, serving the bundled list:', e.message); return bundledConfs(res, req, url); }
    if (ids != null || view === 'slim') return confView(req, res, cc, view, ids);
    if (req.headers['if-none-match'] === cc.etag) { res.writeHead(304, { ETag: cc.etag }); return res.end(); }
    return json(res, 200, { updated: cc.updated, conferences: cc.list }, { ETag: cc.etag });
  }
  /* public: course catalogue and upcoming sessions (static files bundled with the function, like data/conferences.js) */
  if (p === '/api/courses' && m === 'GET') {
    const cc = getCourses(), id = clean(url.searchParams.get('course'), 60);
    if (id && !/^[a-z0-9-]{1,60}$/.test(id)) return json(res, 400, { error: 'bad course id' });
    const b = courseBody(cc, id, url.searchParams.get('all') === '1'), gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (req.headers['if-none-match'] === b.etag) { res.writeHead(304, { ETag: b.etag }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache', ETag: b.etag, Vary: 'Accept-Encoding', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    return res.end(gz ? b.gz : b.body);
  }
  /* public: airport lookup for the itinerary edit form (spec 4.8): code, city or name; at most 10, codes first */
  if (p === '/api/airports' && m === 'GET') {
    const hit = require('./lib/itinerary.js').searchAirports(clean(url.searchParams.get('q'), 40), 10);
    return json(res, 200, { airports: hit.map(a => ({ iata: a.iata, name: a.name, city: a.city, country: a.country, tz: a.tz })) }, { 'Cache-Control': 'public, max-age=3600' });
  }
  /* public: community scores per conference SERIES (all editions), weighted verified x1, unverified x0.5, hidden under 3 reviews */
  if (p === '/api/ratings' && m === 'GET') return json(res, 200, (await getRatings()).v);
  /* public: "Highest rated by attendees" — series with 3+ reviews, by the weighted score; ?specialty= filters, ?limit= 1..50 */
  if (p === '/api/top-rated' && m === 'GET') {
    const rc = await getRatings(), idx = await seriesIdx(), spec = clean(url.searchParams.get('specialty'), 80), lim = Math.min(50, Math.max(1, Math.floor(+url.searchParams.get('limit')) || 6));
    if (!rc.top || rc.topIdx !== idx) { rc.top = RV.topRated(rc.v, k => seriesMeta(idx, k), { limit: 1e6 }); rc.topIdx = idx; }
    const list = (spec ? rc.top.filter(x => x.specialty === spec) : rc.top).slice(0, lim);
    return json(res, 200, { min: RV.MIN_REVIEWS, specialty: spec || null, series: list }, { 'Cache-Control': 'public, max-age=30' });
  }
  /* public: approved "Covered in" links for a series (?series=<key> or ?conf=<id>) */
  if (p === '/api/coverage' && m === 'GET') {
    const key = url.searchParams.has('series') ? clean(url.searchParams.get('series'), 80) : (await seriesIdx()).ofConf.get(clean(url.searchParams.get('conf'), 80));
    if (!key || !validKey(key)) return json(res, 200, []);
    return json(res, 200, (await db.all("SELECT id, series_key \"seriesKey\", type, title, publication, year, url, added_on \"addedOn\" FROM coverage WHERE series_key=? AND status='approved' ORDER BY year DESC, added_on DESC LIMIT 50", key)).map(r => ({ ...r, typeLabel: COV.TYPES[r.type] || r.type })));
  }
  if (p === '/api/reviews' && m === 'GET') {
    const me = await userOf(req), key = url.searchParams.has('series') ? clean(url.searchParams.get('series'), 80) : (await seriesIdx()).ofConf.get(clean(url.searchParams.get('conf'), 80));
    if (!key) return json(res, 200, []);
    return json(res, 200, (await db.all(`SELECT r.*, (SELECT status FROM review_proofs p WHERE p.review_id=r.id ORDER BY p.created DESC LIMIT 1) proof FROM reviews r WHERE r.series_key=? AND ${VISIBLE.replace(/reviews\.id/g, 'r.id')} ORDER BY r.edition_year DESC, (r.verify='verified') DESC, r.created DESC LIMIT 200`, key)).map(r => pubReview(r, me)));
  }

  /* "List your event": public (no account needed; signed-in organisers are linked), rate-limited, with a honeypot field.
     Everything lands in a pending queue; nothing is listed until an admin checks the official page and approves it. */
  if (p === '/api/submissions' && m === 'POST') {
    const b = await readJson(req, 8e3);
    if (b.website) return json(res, 201, { ok: true, status: 'pending' }); /* honeypot filled: looks accepted, nothing is stored */
    const v = LST.validateSubmission(b, { countries: countries(), today: new Date().toISOString().slice(0, 10) });
    if (!v.ok) return json(res, 400, { error: v.error, field: v.field });
    const ct = LST.validateContact(b); if (!ct.ok) return json(res, 400, { error: ct.error, field: ct.field });
    const words = lint(v.value.name + '\n' + v.value.blurb + '\n' + v.value.organiser);
    if (words.length) return json(res, 400, { error: `Describe the event without words like "${words[0].word}": Hoggy lists events without rankings or claims.`, field: 'blurb' });
    if ((await limited('sub:' + ip, 5, 3600e3)) || (await limited('subE:' + ct.email, 5, 3600e3))) return err(res, 429, 'Too many listings sent from here in the last hour. Try again later.');
    const me = await userOf(req);
    await db.run("INSERT INTO submissions(id,json,contact_email,user_id,ip_hash,status,created) VALUES(?,?,?,?,?,'pending',?)", rid(16), JSON.stringify(v.value), ct.email, me ? me.id : null, sha('ip:' + ip).slice(0, 16), now());
    return json(res, 201, { ok: true, status: 'pending' });
  }
  /* "Report a problem with this listing": public, rate-limited, honeypot; goes to the admin desk */
  if (p === '/api/reports' && m === 'POST') {
    const b = await readJson(req, 4e3);
    if (b.website) return json(res, 201, { ok: true });
    const v = LST.validateReport(b); if (!v.ok) return err(res, 400, v.error);
    if (!(await listingName(v.value.kind, v.value.id))) return err(res, 404, 'That listing is not on Hoggy.');
    if (await limited('lr:' + ip, 20, 3600e3)) return err(res, 429, 'Too many reports sent from here in the last hour. Try again later.');
    const me = await userOf(req);
    await db.run("INSERT INTO listing_reports(kind,ref_id,reason,note,user_id,status,created) VALUES(?,?,?,?,?,'open',?)", v.value.kind, v.value.id, v.value.reason, v.value.note || null, me ? me.id : null, now());
    return json(res, 201, { ok: true });
  }

  let mm0;
  const u = await userOf(req);
  if (p === '/api/me' && m === 'GET') return json(res, 200, { user: u ? pub(u) : null, mail: { live: MAIL_LIVE } });
  if (!u) return err(res, 401, 'sign in required');

  if (p.startsWith('/api/admin/')) {
    if (!ADMINS.has(String(u.email).toLowerCase())) return err(res, 403, 'admin only');
    if (!ADMIN_KEY) return err(res, 403, 'admin disabled: set HOGGY_ADMIN_KEY');
    { const k = Buffer.from(String(req.headers['x-admin-key'] || '')), w = Buffer.from(ADMIN_KEY); if (k.length !== w.length || !crypto.timingSafeEqual(k, w)) return err(res, 403, 'admin key required'); }
    let am;
    if (p === '/api/admin/candidates' && m === 'GET') return json(res, 200, (await db.all("SELECT id, source, json, status, created FROM candidates WHERE status='pending' ORDER BY created DESC LIMIT 200")).map(r => ({ ...r, json: JSON.parse(r.json) })));
    if ((am = p.match(/^\/api\/admin\/candidates\/(cand-[a-f0-9]{14})$/)) && m === 'POST') {
      const b = await readJson(req, 8e3);
      if (b.action === 'reject') { await db.run("UPDATE candidates SET status='rejected' WHERE id=?", am[1]); return json(res, 200, { ok: true }); }
      if (b.action !== 'approve' || !b.conference) return err(res, 400, 'action approve|reject');
      const c = { ...b.conference, cpdHours: +b.conference.cpdHours, lat: +b.conference.lat || 0, lng: +b.conference.lng || 0, datesConfirmed: b.conference.datesConfirmed === true, dateStatus: b.conference.datesConfirmed === true ? 'confirmed' : 'estimated', lastVerified: new Date().toISOString().slice(0, 10) };
      const why = validateConf(c); if (why) return err(res, 400, why);
      if (await db.get('SELECT 1 FROM conferences WHERE id=?', c.id)) return err(res, 409, 'id exists');
      await db.run("INSERT INTO conferences(id,json,status,source,updated,checked) VALUES(?,?,'published','approved-candidate',?,0)", c.id, JSON.stringify(c), now());
      await db.run("UPDATE candidates SET status='approved' WHERE id=?", am[1]); confCache = null; return json(res, 200, { ok: true });
    }
    if ((am = p.match(/^\/api\/admin\/conferences\/([a-z0-9-]{3,80})$/)) && m === 'POST') {
      const b = await readJson(req, 8e3), row = await db.get('SELECT json FROM conferences WHERE id=?', am[1]); if (!row) return err(res, 404, 'not found');
      if (['published', 'hidden', 'flagged'].includes(b.status)) await db.run('UPDATE conferences SET status=?, updated=? WHERE id=?', b.status, now(), am[1]);
      if (b.patch && typeof b.patch === 'object') { const c = { ...JSON.parse(row.json), ...b.patch, id: am[1] }; const why = validateConf(c); if (why) return err(res, 400, why); await db.run("UPDATE conferences SET json=?, updated=?, source='live-edited' WHERE id=?", JSON.stringify(c), now(), am[1]); }
      confCache = null; return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/changes' && m === 'GET') return json(res, 200, (await db.all(`SELECT d.id, d.conf_id "confId", d.patch, d.created, c.json cj FROM date_changes d JOIN conferences c ON c.id=d.conf_id WHERE d.status='pending' ORDER BY d.created DESC LIMIT 200`)).map(r => { const cur = JSON.parse(r.cj); return { id: r.id, confId: r.confId, name: cur.name, current: { start: cur.start, end: cur.end, city: cur.city }, proposed: JSON.parse(r.patch), created: r.created }; }));
    if ((am = p.match(/^\/api\/admin\/changes\/(\d{1,12})$/)) && m === 'POST') {
      const b = await readJson(req, 2e3), ch = await db.get("SELECT * FROM date_changes WHERE id=? AND status='pending'", +am[1]); if (!ch) return err(res, 404, 'not found');
      if (b.action === 'reject') { await db.run("UPDATE date_changes SET status='rejected' WHERE id=?", ch.id); return json(res, 200, { ok: true }); }
      if (b.action !== 'approve') return err(res, 400, 'approve|reject');
      const row = await db.get('SELECT json FROM conferences WHERE id=?', ch.conf_id), pt = JSON.parse(ch.patch), c = { ...JSON.parse(row.json), start: pt.start, end: pt.end, datesConfirmed: true, dateStatus: 'confirmed', lastVerified: new Date().toISOString().slice(0, 10), provenance: 'organiser-jsonld', sourceUrl: pt.evidenceUrl || JSON.parse(row.json).sourceUrl };
      if (pt.city && b.useCity) c.city = pt.city;
      const why = validateConf(c); if (why) return err(res, 400, why);
      await db.run("UPDATE conferences SET json=?, updated=?, source='live-edited' WHERE id=?", JSON.stringify(c), now(), ch.conf_id); await db.run("UPDATE date_changes SET status='approved' WHERE id=?", ch.id); confCache = null; return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/reported' && m === 'GET') { const idx = await seriesIdx(); return json(res, 200, (await db.all('SELECT r.id, r.series_key "seriesKey", r.edition_year "editionYear", r.city, r.rating, r.text, r.author, (SELECT COUNT(*) FROM review_reports x WHERE x.weight=1 AND x.review_id=r.id) reports FROM reviews r WHERE (SELECT COUNT(*) FROM review_reports x WHERE x.weight=1 AND x.review_id=r.id) >= 1 ORDER BY reports DESC LIMIT 100')).map(r => ({ ...r, title: seriesName(idx, r.seriesKey) }))); }
    /* proof-of-attendance queue: the only place a proof file can be read */
    if (p === '/api/admin/proofs' && m === 'GET') { const idx = await seriesIdx(); return json(res, 200, (await db.all(`SELECT p.id, p.kind, p.name, p.type, p.size, p.created, r.id "reviewId", r.series_key "seriesKey", r.edition_year "editionYear", r.city, r.author, r.text, r.rating, u.email FROM review_proofs p JOIN reviews r ON r.id=p.review_id JOIN users u ON u.id=p.user_id WHERE p.status='pending' AND r.verify='pending_proof' ORDER BY p.created LIMIT 200`)).map(r => ({ ...r, kindLabel: RV.PROOF_KINDS[r.kind] || r.kind, title: seriesName(idx, r.seriesKey) }))); }
    if ((am = p.match(/^\/api\/admin\/proofs\/([a-f0-9]{32})\/file$/)) && m === 'GET') {
      const f = await db.get('SELECT name, type, data FROM review_proofs WHERE id=?', am[1]); if (!f) return err(res, 404, 'not found'); if (!f.data) return err(res, 410, 'file deleted after the decision');
      res.writeHead(200, { 'Content-Type': f.type, 'Content-Disposition': 'attachment; filename="' + String(f.name || 'proof').replace(/[^\w.\- ]/g, '_') + '"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(Buffer.from(f.data));
    }
    if ((am = p.match(/^\/api\/admin\/proofs\/([a-f0-9]{32})$/)) && m === 'POST') {
      const b = await readJson(req, 2e3), pf = await db.get("SELECT id, review_id FROM review_proofs WHERE id=? AND status='pending'", am[1]); if (!pf) return err(res, 404, 'not found');
      if (b.action !== 'approve' && b.action !== 'reject') return err(res, 400, 'approve|reject');
      await db.tx(async t => { /* the file is deleted either way; only the decision is kept */
        await t.run('UPDATE review_proofs SET status=?, note=?, decided=?, decided_by=?, data=NULL WHERE id=?', b.action === 'approve' ? 'approved' : 'rejected', clean(b.note, 200) || null, now(), u.email, pf.id);
        if (b.action === 'approve') await t.run("UPDATE reviews SET verify='verified', verified_by='admin' WHERE id=?", pf.review_id);
        else await t.run("UPDATE reviews SET verify=CASE WHEN EXISTS (SELECT 1 FROM receipt_checks k WHERE k.user_id=reviews.user_id AND k.series_key=reviews.series_key AND k.edition_year=reviews.edition_year AND k.status='pending') THEN 'pending_receipt' ELSE 'none' END WHERE id=? AND verify='pending_proof'", pf.review_id);
      });
      ratingsCache = null; return json(res, 200, { ok: true });
    }
    /* emailed registration receipts that matched an edition (decision B): admin approves or rejects; the file is admin-only */
    if (p === '/api/admin/receipts' && m === 'GET') {
      const idx = await seriesIdx();
      const rows = await db.all(`SELECT k.id, k.series_key "seriesKey", k.edition_year "editionYear", k.conf_id "confId", k.vendor, k.amount, k.currency, k.receipt_date "receiptDate", k.subject, k.file_name "fileName", k.file_type "fileType", k.size, k.created, u.email, u.name,
          r.id "reviewId", r.author, r.text, r.rating, r.city, r.verify FROM receipt_checks k JOIN users u ON u.id=k.user_id LEFT JOIN reviews r ON r.user_id=k.user_id AND r.series_key=k.series_key AND r.edition_year=k.edition_year WHERE k.status='pending' ORDER BY k.created LIMIT 200`);
      return json(res, 200, rows.map(({ reviewId, author, text, rating, city, verify, ...k }) => ({ ...k, title: seriesName(idx, k.seriesKey), hasFile: k.size > 0, review: reviewId ? { id: reviewId, author, text, rating, city: city || '', verify } : null })));
    }
    if ((am = p.match(/^\/api\/admin\/receipts\/([a-f0-9]{32})\/file$/)) && m === 'GET') {
      const f = await db.get('SELECT file_name name, file_type type, data FROM receipt_checks WHERE id=?', am[1]); if (!f) return err(res, 404, 'not found'); if (!f.data) return err(res, 410, 'file deleted after the decision');
      res.writeHead(200, { 'Content-Type': f.type || 'application/octet-stream', 'Content-Disposition': 'attachment; filename="' + String(f.name || 'receipt').replace(/[^\w.\- ]/g, '_') + '"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(Buffer.from(f.data));
    }
    if ((am = p.match(/^\/api\/admin\/receipts\/([a-f0-9]{32})$/)) && m === 'POST') {
      const b = await readJson(req, 2e3), k = await db.get("SELECT id, user_id, series_key, edition_year FROM receipt_checks WHERE id=? AND status='pending'", am[1]); if (!k) return err(res, 404, 'not found');
      if (b.action !== 'approve' && b.action !== 'reject') return err(res, 400, 'approve|reject');
      await db.tx(async t => { /* the admin copy of the file is deleted either way (the user keeps theirs); the decision is kept */
        await t.run('UPDATE receipt_checks SET status=?, note=?, decided=?, decided_by=?, data=NULL WHERE id=?', b.action === 'approve' ? 'approved' : 'rejected', clean(b.note, 200) || null, now(), u.email, k.id);
        if (b.action === 'approve') await t.run("UPDATE reviews SET verify='verified', verified_by='receipt' WHERE user_id=? AND series_key=? AND edition_year=? AND verify!='verified'", k.user_id, k.series_key, k.edition_year);
        else await t.run("UPDATE reviews SET verify='none' WHERE user_id=? AND series_key=? AND edition_year=? AND verify='pending_receipt'", k.user_id, k.series_key, k.edition_year);
      });
      ratingsCache = null; return json(res, 200, { ok: true });
    }
    /* "Covered in" links: pending suggestions, approve/reject, and admin-added links (published straight away) */
    if (p === '/api/admin/coverage' && m === 'GET') {
      const idx = await seriesIdx();
      return json(res, 200, (await db.all(`SELECT c.id, c.series_key "seriesKey", c.type, c.title, c.publication, c.year, c.url, c.added_on "addedOn", u.email "addedBy" FROM coverage c LEFT JOIN users u ON u.id=c.added_by WHERE c.status='pending' ORDER BY c.added_on LIMIT 200`)).map(r => ({ ...r, typeLabel: COV.TYPES[r.type] || r.type, seriesTitle: seriesName(idx, r.seriesKey) })));
    }
    if (p === '/api/admin/coverage' && m === 'POST') {
      const b = await readJson(req, 4e3), idx = await seriesIdx(), ref = clean(b.series || b.conf, 80), key = idx.by.has(ref) ? ref : idx.ofConf.get(ref);
      if (!key) return err(res, 400, 'unknown conference: use a conference id or series key');
      const v = COV.validate(b); if (!v.ok) return err(res, 400, v.error);
      try { const r = await db.get("INSERT INTO coverage(series_key,type,title,publication,year,url,added_by,added_on,status,decided,decided_by) VALUES(?,?,?,?,?,?,?,?,'approved',?,?) RETURNING id", key, v.value.type, v.value.title || null, v.value.publication, v.value.year, v.value.url, u.id, now(), now(), u.email); return json(res, 201, { ok: true, id: r.id, seriesKey: key, status: 'approved' }); }
      catch (e) { if (DB.isUnique(e)) return err(res, 409, 'that link is already listed for this conference'); throw e; }
    }
    if ((am = p.match(/^\/api\/admin\/coverage\/(\d{1,12})$/)) && m === 'POST') {
      const b = await readJson(req, 1e3); if (b.action !== 'approve' && b.action !== 'reject') return err(res, 400, 'approve|reject');
      const r = await db.run("UPDATE coverage SET status=?, decided=?, decided_by=? WHERE id=? AND status='pending'", b.action === 'approve' ? 'approved' : 'rejected', now(), u.email, +am[1]);
      if (!r.changes) return err(res, 404, 'not found'); return json(res, 200, { ok: true });
    }
    if ((am = p.match(/^\/api\/admin\/reviews\/(\d{1,12})$/)) && m === 'POST') { const b = await readJson(req, 1e3); if (b.action === 'delete') await db.run('DELETE FROM reviews WHERE id=?', +am[1]); else if (b.action === 'restore') await db.run('DELETE FROM review_reports WHERE review_id=?', +am[1]); else return err(res, 400, 'delete|restore'); ratingsCache = null; return json(res, 200, { ok: true }); }
    /* organiser submissions: approve only after checking the official page and pasting its date line (the evidence rule) */
    if (p === '/api/admin/submissions' && m === 'GET') {
      return json(res, 200, (await db.all("SELECT s.id, s.json, s.contact_email \"contactEmail\", s.user_id \"userId\", s.created FROM submissions s WHERE s.status='pending' ORDER BY s.created LIMIT 200")).map(r => {
        const v = JSON.parse(r.json); return { id: r.id, created: r.created, contactEmail: r.contactEmail, signedIn: r.userId != null, listing: v, country: (countries()[v.countryCode] || {}).name || v.countryCode, siteRoot: isSiteRoot(v.url) };
      }));
    }
    if ((am = p.match(/^\/api\/admin\/submissions\/([a-f0-9]{32})$/)) && m === 'POST') {
      const b = await readJson(req, 12e3), row = await db.get("SELECT id, json, created FROM submissions WHERE id=? AND status='pending'", am[1]); if (!row) return err(res, 404, 'not found');
      if (!['edit', 'approve', 'reject'].includes(b.action)) return err(res, 400, 'edit|approve|reject');
      if (b.action === 'reject') { await db.run("UPDATE submissions SET status='rejected', note=?, decided=?, decided_by=? WHERE id=?", clean(b.note, 300) || null, now(), u.email, row.id); return json(res, 200, { ok: true }); }
      const day = new Date().toISOString().slice(0, 10);
      let v = JSON.parse(row.json);
      if (b.listing && typeof b.listing === 'object') { const e = LST.validateSubmission({ ...v, ...b.listing }, { countries: countries(), today: day }); if (!e.ok) return json(res, 400, { error: e.error, field: e.field }); v = e.value; }
      if (b.action === 'edit') { await db.run('UPDATE submissions SET json=? WHERE id=?', JSON.stringify(v), row.id); return json(res, 200, { ok: true, listing: v }); }
      const quote = clean(b.datesQuote, 200);
      if (quote.length < 6) return json(res, 400, { error: 'Open the official page and paste the line that gives the dates before approving.', field: 'datesQuote' });
      let id = LST.idFor(v); for (let i = 2; await db.get('SELECT 1 FROM conferences WHERE id=?', id); i++) id = LST.idFor(v).slice(0, 76) + '-' + i;
      const c = LST.listingRow(v, { countries: countries(), quote, today: day, submittedOn: new Date(row.created).toISOString().slice(0, 10), cpdConfirmed: b.cpdConfirmed === true, id });
      const why = evidenceProblem(c, { today: day }) || validateConf(c);
      if (why) return json(res, 400, { error: 'Not approved: ' + why + '. Edit the listing (for example the event page link) or the pasted line, then approve again.', field: /quote/.test(why) ? 'datesQuote' : 'url' });
      const words = Object.entries(c).filter(([k, x]) => typeof x === 'string' && !/url$/i.test(k) && k !== 'datesQuote' && lint(x).length);
      if (words.length) return json(res, 400, { error: `Edit the ${words[0][0]}: it has a word Hoggy's copy rules do not allow (${lint(words[0][1])[0].word}).`, field: words[0][0] });
      await db.tx(async t => {
        await t.run("INSERT INTO conferences(id,json,status,source,updated,checked) VALUES(?,?,'published','organiser-submitted',?,0)", c.id, JSON.stringify(c), now());
        await t.run("UPDATE submissions SET status='approved', json=?, conf_id=?, decided=?, decided_by=? WHERE id=?", JSON.stringify(v), c.id, now(), u.email, row.id);
      });
      confCache = null; return json(res, 200, { ok: true, id: c.id });
    }
    /* problem reports on listings */
    if (p === '/api/admin/reports' && m === 'GET') {
      const rows = await db.all("SELECT id, kind, ref_id \"refId\", reason, note, user_id \"userId\", created FROM listing_reports WHERE status='open' ORDER BY created LIMIT 300");
      const out = []; for (const r of rows) out.push({ ...r, signedIn: r.userId != null, userId: undefined, reasonLabel: LST.REASONS[r.reason] || r.reason, name: (await listingName(r.kind, r.refId)) || r.refId });
      return json(res, 200, out);
    }
    if ((am = p.match(/^\/api\/admin\/reports\/(\d{1,12})$/)) && m === 'POST') {
      const b = await readJson(req, 2e3); if (b.action !== 'resolve' && b.action !== 'dismiss') return err(res, 400, 'resolve|dismiss');
      const r = await db.run("UPDATE listing_reports SET status=?, decided=?, decided_by=? WHERE id=? AND status='open'", b.action === 'resolve' ? 'resolved' : 'dismissed', now(), u.email, +am[1]);
      if (!r.changes) return err(res, 404, 'not found'); return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/ingest' && m === 'POST') { runIngest(60); return json(res, 202, { started: true }); }
    if (p === '/api/admin/runs' && m === 'GET') return json(res, 200, (await db.all('SELECT id, started, finished, summary FROM ingest_runs ORDER BY id DESC LIMIT 20')).map(r => ({ ...r, summary: JSON.parse(r.summary) })));
    return err(res, 404, 'not found');
  }
  /* hospitals: organisations, roles, approvals, budgets, claims to finance, notifications (lib/hospital-api.js) */
  if (await HOSP.handle(req, res, url, u, ip)) return;
  /* itinerary: items, edits with a version, review (lib/itinerary-api.js) */
  if (await ITIN.handle(req, res, url, u)) return;
  if (p === '/api/state' && m === 'GET') { const r = await db.get('SELECT json, rev FROM state WHERE user_id=?', u.id); return json(res, 200, r ? { state: JSON.parse(r.json), rev: r.rev } : { state: null, rev: 0 }); }
  if (p === '/api/state' && m === 'PUT') {
    if (await limited('st:' + u.id, 60, 60e3)) return err(res, 429, 'slow down');
    const b = await readJson(req, 1.5e6), cur = await db.get('SELECT rev FROM state WHERE user_id=?', u.id), rev = cur ? cur.rev : 0;
    if (typeof b.state !== 'object' || !b.state) return err(res, 400, 'state required');
    if (Number(b.baseRev) !== rev) return json(res, 409, { error: 'conflict', rev });
    /* compare-and-set on rev, so two instances cannot both accept a write from the same base */
    const r = await db.run('INSERT INTO state(user_id,json,rev,updated) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET json=excluded.json, rev=excluded.rev, updated=excluded.updated WHERE state.rev=?', u.id, JSON.stringify(b.state), rev + 1, now(), rev);
    if (!r.changes) { const c2 = await db.get('SELECT rev FROM state WHERE user_id=?', u.id); return json(res, 409, { error: 'conflict', rev: c2 ? c2.rev : 0 }); }
    return json(res, 200, { rev: rev + 1 });
  }
  /* a signed-in user suggests a "Covered in" link: always pending until an admin approves it */
  if (p === '/api/coverage' && m === 'POST') {
    const b = await readJson(req, 4e3), idx = await seriesIdx(), key = clean(b.series, 80);
    if (!validKey(key) || !idx.by.has(key)) return err(res, 400, 'unknown conference');
    const v = COV.validate(b); if (!v.ok) return err(res, 400, v.error);
    if (await limited('cov:' + u.id, 20, 3600e3)) return err(res, 429, 'too many suggestions, try later');
    try { const r = await db.get("INSERT INTO coverage(series_key,type,title,publication,year,url,added_by,added_on,status) VALUES(?,?,?,?,?,?,?,?,'pending') RETURNING id", key, v.value.type, v.value.title || null, v.value.publication, v.value.year, v.value.url, u.id, now()); return json(res, 201, { ok: true, id: r.id, status: 'pending' }); }
    catch (e) { if (DB.isUnique(e)) return err(res, 409, 'That link has already been suggested for this conference.'); throw e; }
  }
  if (p === '/api/my-reviews' && m === 'GET') return json(res, 200, await db.all('SELECT id, series_key "seriesKey", edition_year "editionYear", verify FROM reviews WHERE user_id=?', u.id));
  /* Post one review per year attended (several past years in one go). Ratings and comment are the user's; verification never
     comes from the request: only an admin-approved registration receipt the server received by email, or an admin-approved proof. */
  if (p === '/api/reviews' && m === 'POST') {
    const b = await readJson(req, 8e3), key = clean(b.series, 80), eds = validKey(key) ? (await seriesIdx()).by.get(key) : null;
    if (!eds) return err(res, 400, 'unknown conference');
    const R = RV.parseRatings(b.ratings), text = clean(b.text, REVIEW_MAX);
    if (!R) return err(res, 400, 'rate all five areas from 1 to 5');
    if (text.length < 10) return err(res, 400, 'write at least 10 characters');
    const asked = Array.isArray(b.editions) ? b.editions.slice(0, 12) : [], Y = new Date().getUTCFullYear(), todayIso = new Date().toISOString().slice(0, 10), list = [], seen = new Set();
    for (const e of asked) {
      const year = Number(e && e.year); if (!Number.isInteger(year) || year < Y - 10 || year > Y) return err(res, 400, `pick years from ${Y - 10} to ${Y}`);
      if (seen.has(year)) continue; seen.add(year);
      const known = eds.filter(x => x.year === year).sort((x, y) => x.start.localeCompare(y.start))[0];
      if (known && known.start > todayIso) return err(res, 400, `the ${year} meeting has not happened yet`);
      list.push({ year, confId: known ? known.id : null, city: known ? known.city : (clean(e.city, 60) || null) });
    }
    if (!list.length) return err(res, 400, 'pick the year you attended');
    const dup = []; for (const e of list) if (await db.get('SELECT 1 FROM reviews WHERE user_id=? AND series_key=? AND edition_year=?', u.id, key, e.year)) dup.push(e.year);
    if (dup.length) return json(res, 409, { error: `you have already reviewed ${dup.join(', ')}: edit that review instead`, years: dup });
    if (await limited('rv:' + u.id, 20, 3600e3)) return err(res, 429, 'too many reviews, try later');
    let out;
    try {
      out = await db.tx(async t => {
        const o = [];
        for (const e of list) {
          /* an emailed receipt for this edition: verified only once an admin approved it; while it waits, pending_receipt */
          const rc = await t.get("SELECT status FROM receipt_checks WHERE user_id=? AND series_key=? AND edition_year=? AND status IN ('pending','approved') ORDER BY (status='approved') DESC LIMIT 1", u.id, key, e.year);
          const verify = !rc ? 'none' : rc.status === 'approved' ? 'verified' : 'pending_receipt';
          const r = await t.get('INSERT INTO reviews(user_id,series_key,edition_year,conf_id,city,rating,content,networking,venue,value,cpd,text,author,created,updated,verify,verified_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id', u.id, key, e.year, e.confId, e.city, RV.overall(R), R.content, R.networking, R.venue, R.value, R.cpd, text, u.name || 'Clinician', now(), now(), verify, verify === 'verified' ? 'receipt' : null);
          o.push({ id: r.id, editionYear: e.year, city: e.city || '', verify });
        }
        return o;
      });
    } catch (e) { if (DB.isUnique(e)) return json(res, 409, { error: 'you have already reviewed that year: edit that review instead', years: list.map(x => x.year) }); throw e; }
    ratingsCache = null;
    return json(res, 201, { reviews: out });
  }
  if ((mm0 = p.match(/^\/api\/reviews\/(\d{1,12})$/)) && (m === 'PUT' || m === 'DELETE')) { /* author only; organisers and other users cannot edit or delete */
    const rv = await db.get('SELECT id, conf_id FROM reviews WHERE id=? AND user_id=?', +mm0[1], u.id); if (!rv) return err(res, 404, 'not found');
    if (m === 'DELETE') { await db.run('DELETE FROM reviews WHERE id=?', rv.id); ratingsCache = null; return json(res, 200, { ok: true }); }
    const b = await readJson(req, 8e3), R = RV.parseRatings(b.ratings), text = clean(b.text, REVIEW_MAX);
    if (!R) return err(res, 400, 'rate all five areas from 1 to 5');
    if (text.length < 10) return err(res, 400, 'write at least 10 characters');
    const setCity = !rv.conf_id; /* a known edition's city comes from the conference row */
    await db.run(`UPDATE reviews SET rating=?, content=?, networking=?, venue=?, value=?, cpd=?, text=?, updated=?${setCity ? ', city=?' : ''} WHERE id=?`, RV.overall(R), R.content, R.networking, R.venue, R.value, R.cpd, text, now(), ...(setCity ? [clean(b.city, 60) || null] : []), rv.id);
    ratingsCache = null; return json(res, 200, { ok: true });
  }
  /* proof of attendance: kept private, read only through the admin endpoints, deleted once an admin decides */
  if ((mm0 = p.match(/^\/api\/reviews\/(\d{1,12})\/proof$/)) && m === 'POST') {
    const rv = await db.get('SELECT id, verify FROM reviews WHERE id=? AND user_id=?', +mm0[1], u.id); if (!rv) return err(res, 404, 'not found');
    if (rv.verify === 'verified') return err(res, 409, 'this review is already verified');
    const kind = String(url.searchParams.get('kind') || ''); if (!RV.PROOF_KINDS[kind]) return err(res, 400, 'kind: certificate, cpd or receipt');
    if (await limited('pf:' + u.id, 10, 3600e3)) return err(res, 429, 'slow down');
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), data = await readBody(req, PROOF_MAX);
    if (!data.length || !PROOF_TYPES.has(type) || !magicOk(type, data)) return err(res, 415, 'PDF, JPG or PNG only');
    const id = rid(16);
    await db.tx(async t => {
      await t.run("DELETE FROM review_proofs WHERE review_id=? AND status='pending'", rv.id);
      await t.run('INSERT INTO review_proofs(id,review_id,user_id,kind,name,type,size,data,status,created) VALUES(?,?,?,?,?,?,?,?,?,?)', id, rv.id, u.id, kind, clean(url.searchParams.get('name') || 'proof', 100), type, data.length, data, 'pending', now());
      await t.run("UPDATE reviews SET verify='pending_proof' WHERE id=?", rv.id);
    });
    return json(res, 201, { ok: true, verify: 'pending_proof' });
  }
  if ((mm0 = p.match(/^\/api\/reviews\/(\d{1,12})\/report$/)) && m === 'POST') {
    const rv = await db.get('SELECT user_id FROM reviews WHERE id=?', +mm0[1]); if (!rv) return err(res, 404, 'not found'); if (rv.user_id === u.id) return err(res, 400, 'cannot report your own review');
    if (await limited('rp:' + u.id, 30, 3600e3)) return err(res, 429, 'slow down');
    const age = now() - (await db.get('SELECT created FROM users WHERE id=?', u.id)).created;
    await db.run('INSERT INTO review_reports(review_id,user_id,created,weight) VALUES(?,?,?,?) ON CONFLICT DO NOTHING', +mm0[1], u.id, now(), age >= REPORT_MIN_AGE ? 1 : 0); ratingsCache = null; return json(res, 200, { ok: true });
  }
  /* Snap receipt: read one uploaded receipt (raw body, Content-Type header). Nothing is stored here; the browser saves the
     receipt and its file the usual way once the doctor taps "Looks right". */
  if (p === '/api/receipts/read' && m === 'POST') {
    if (await limited('rd:' + u.id, READ_PER_HOUR, 3600e3)) return err(res, 429, 'You have read a lot of receipts this hour. Fill this one in by hand, or try again later.');
    const claimed = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!READER.IMAGE_TYPES.has(claimed) && claimed !== 'application/pdf' && !/^image\/hei[cf]$/.test(claimed)) return err(res, 415, 'Use a JPG, PNG or WebP photo, or a PDF.');
    if (+req.headers['content-length'] > READER.MAX.pdf) { res.setHeader('Connection', 'close'); return err(res, 413, 'Files can be up to 10 MB (photos up to 5 MB).'); }
    const data = await readBody(req, READER.MAX.pdf), type = READER.sniff(data);
    if (!data.length || !type || (type !== claimed && !(type === 'image/heic' && /^image\/hei[cf]$/.test(claimed)))) return err(res, 415, 'That file is not the JPG, PNG, WebP or PDF it says it is.');
    if (type === 'image/heic') return err(res, 415, 'HEIC photos cannot be read here. Share the photo as JPG, or take a screenshot of it.');
    if (type !== 'application/pdf' && data.length > READER.MAX.image) return err(res, 413, 'Photos can be up to 5 MB.');
    const home = /^[A-Z]{3}$/.test(url.searchParams.get('cur') || '') ? url.searchParams.get('cur') : 'AUD';
    return json(res, 200, await READER.readReceipt(data, type, { client: READ_CLIENT, model: READ_MODEL, pdfText, home, log: m2 => console.error(m2) }));
  }
  if (p === '/api/inbox' && m === 'GET') return json(res, 200, await db.all('SELECT id,vendor,amount,currency,date,category,subject,sender,file_id "fileId",file_name "fileName",file_type "fileType",created FROM inbox WHERE user_id=? ORDER BY created', u.id));
  let mm;
  if ((mm = p.match(/^\/api\/inbox\/([a-f0-9]{8,40})\/claim$/)) && m === 'POST') { /* move an emailed file into the user's receipt store on the server, then drop the inbox row; never delete unless the file landed */
    const b = await readJson(req, 500), key = String(b.key || ''); if (!/^[\w-]{3,60}$/.test(key)) return err(res, 400, 'bad key');
    const it = await db.get('SELECT file_id FROM inbox WHERE id=? AND user_id=?', mm[1], u.id); if (!it) return err(res, 404, 'not found');
    let out;
    try {
      out = await db.tx(async t => {
        if (it.file_id) {
          const f = await t.get('SELECT name,type,data FROM files WHERE id=? AND user_id=?', it.file_id, u.id); if (!f) return 'missing';
          await t.run('INSERT INTO files(id,user_id,name,type,data) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,type=excluded.type,data=excluded.data', 'u' + u.id + ':' + key, u.id, f.name, f.type, f.data);
          await t.run('DELETE FROM files WHERE id=? AND user_id=?', it.file_id, u.id);
        }
        await t.run('DELETE FROM inbox WHERE id=? AND user_id=?', mm[1], u.id);
        return 'ok';
      });
    } catch (e) { console.error('claim failed', e.message); return err(res, 500, 'could not store file'); }
    if (out === 'missing') return err(res, 409, 'file missing');
    return json(res, 200, { ok: true });
  }
  if ((mm = p.match(/^\/api\/inbox\/([a-f0-9]{8,40})$/)) && m === 'DELETE') { await db.run('DELETE FROM files WHERE user_id=? AND id=(SELECT file_id FROM inbox WHERE id=? AND user_id=?)', u.id, mm[1], u.id); await db.run('DELETE FROM inbox WHERE id=? AND user_id=?', mm[1], u.id); return json(res, 200, { ok: true }); }
  /* receipt files: a server copy per signed-in user so receipts survive a cleared browser and open on any device */
  if (p === '/api/rfiles' && m === 'GET') { const pre = 'u' + u.id + ':'; return json(res, 200, (await db.all('SELECT id FROM files WHERE user_id=? ORDER BY id', u.id)).map(x => x.id).filter(id => id.startsWith(pre)).map(id => id.slice(pre.length))); }
  if ((mm = p.match(/^\/api\/rfile\/([\w-]{3,60})$/))) {
    const fid = 'u' + u.id + ':' + mm[1];
    if (m === 'GET') {
      const f = await db.get('SELECT name,type,data FROM files WHERE id=? AND user_id=?', fid, u.id);
      if (!f) return err(res, 404, 'not found');
      res.writeHead(200, { 'Content-Type': f.type, 'Content-Disposition': 'attachment; filename="' + String(f.name || 'receipt').replace(/[^\w.\- ]/g, '_') + '"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(Buffer.from(f.data));
    }
    if (m === 'PUT') {
      if (await limited('rf:' + u.id, 60, 60e3)) return err(res, 429, 'slow down');
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), data = await readBody(req, 16e6);
      const isText = type === 'text/plain' && data.length <= 100e3;
      if (!data.length || !(isText || (ALLOWED_FILES.has(type) && magicOk(type, data)))) return err(res, 415, 'unsupported file');
      const used = (await db.get('SELECT COALESCE(SUM(length(data)),0) n FROM files WHERE user_id=? AND id!=?', u.id, fid)).n;
      if (used + data.length > 100e6) return err(res, 413, 'storage full');
      await db.run('INSERT INTO files(id,user_id,name,type,data) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,type=excluded.type,data=excluded.data', fid, u.id, clean(url.searchParams.get('name') || 'receipt', 100), type, data);
      return json(res, 200, { ok: true });
    }
    if (m === 'DELETE') { await db.run('DELETE FROM files WHERE id=? AND user_id=?', fid, u.id); return json(res, 200, { ok: true }); }
  }
  if ((mm = p.match(/^\/api\/files\/([a-f0-9]{8,40})$/)) && m === 'GET') {
    const f = await db.get('SELECT name,type,data FROM files WHERE id=? AND user_id=?', mm[1], u.id);
    if (!f) return err(res, 404, 'not found');
    res.writeHead(200, { 'Content-Type': f.type, 'Content-Disposition': `attachment; filename="${String(f.name || 'receipt').replace(/[^\w.\- ]/g, '_')}"`, 'Cache-Control': 'private, no-store' });
    return res.end(Buffer.from(f.data));
  }
  /* r4 item 2: change password. The current one is checked (403 when wrong, rate-limited like sign-in); every other
     session of this account is signed out; this one stays */
  if (p === '/api/password' && m === 'POST') {
    if (await tooMany('pw:' + u.id, 10, 900e3)) return err(res, 429, MSG.loginLimit);
    const b = await readJson(req, 4e3), nw = String(b.password || ''), row = await db.get('SELECT pass FROM users WHERE id=?', u.id);
    if (!(await checkPw(String(b.current || ''), row.pass))) { await hit('pw:' + u.id); return err(res, 403, 'Wrong password'); }
    if (nw.length < PW_MIN || nw.length > 200) return err(res, 400, nw.length > 200 ? 'Use at most 200 characters for your password.' : MSG.pwLen);
    await db.run('UPDATE users SET pass=? WHERE id=?', await hashPw(nw), u.id);
    const sid = cookies(req).hoggy_sid; await db.run('DELETE FROM sessions WHERE user_id=? AND sid<>?', u.id, sha(sid || ''));
    return json(res, 200, { ok: true });
  }
  if (p === '/api/account' && m === 'DELETE') {
    const b = await readJson(req, 2e3), row = await db.get('SELECT pass FROM users WHERE id=?', u.id);
    if (!(await checkPw(String(b.password || ''), row.pass))) return err(res, 403, MSG.pwBad);
    await HOSP.beforeAccountDelete(u.id); /* the hospital keeps an admin, or is removed with its last member */
    await db.run('DELETE FROM users WHERE id=?', u.id); ratingsCache = null;
    res.setHeader('Set-Cookie', 'hoggy_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return json(res, 200, { ok: true });
  }
  return err(res, 404, 'not found');
}

/* Accepts Postmark-style {To, From, Subject, TextBody, HtmlBody, Attachments:[{Name,ContentType,Content(b64)}]} or simple {to,from,subject,text,attachments}. */
async function inbound(res, b) {
  const get = (...k) => { for (const x of k) if (b[x] != null) return b[x]; return ''; };
  const to = String(get('OriginalRecipient', 'To', 'to')), subject = clean(get('Subject', 'subject'), 200), sender = clean(get('From', 'from'), 200);
  let text = String(get('TextBody', 'text') || '');
  if (!text && b.HtmlBody) text = String(b.HtmlBody).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  /* dr-<hex>@ or dr-<hex>+<tag>@ (the trip's tag: spec 4.6 rule 1) */
  const m = to.match(new RegExp('(dr-[a-f0-9]{20})(?:\\+([a-z0-9][a-z0-9-]{0,39}))?@' + MAIL_DOMAIN.replace(/\./g, '\\.'), 'i'));
  if (!m) return json(res, 202, { ok: false, reason: 'no matching inbox' });
  const u = await db.get('SELECT id, email, name FROM users WHERE inbox=?', m[1].toLowerCase());
  if (!u) return json(res, 202, { ok: false, reason: 'no matching inbox' });
  /* itinerary (slice 5): the same email goes through ingest() too; the receipt path below is unchanged */
  let itin = null;
  try { itin = await itineraryFromMail(u, b, { tag: m[2] || get('MailboxHash') || (String(subject).match(/(?:^|\s)#([a-z][a-z0-9-]{1,39})\b/i) || [])[1] || null, to, subject, sender }); }
  catch (e) { console.error('itinerary import from mail failed: ' + String((e && (e.code || e.name)) || 'error')); }
  /* patient mail keeps nothing anywhere, the receipt inbox included (itinerary review r10, fix 4): what the itinerary
     reader flagged, or, when it did not run, the same check on the subject and body. Receipts are otherwise unchanged */
  const CL = require('./lib/clinical.js');
  if ((itin && itin.nothing && itin.nothing.clinical) || (!itin && CL.clinical(`${subject}\n${text}`))) return json(res, 202, { ok: false, reason: 'not kept' });
  if ((await db.get('SELECT COUNT(*) n FROM inbox WHERE user_id=?', u.id)).n >= 50) return json(res, 202, { ok: false, reason: 'inbox full' });
  const forParse = `Subject: ${subject}\n${text.slice(0, 20000)}`;
  let parsed = parseReceipt(forParse.includes('From:') ? forParse : `From: ${sender}\n${forParse}`, 'AUD');
  const atts = Array.isArray(b.Attachments || b.attachments) ? (b.Attachments || b.attachments).slice(0, 5) : [];
  let fileId = null, fileName = null, fileType = null, fileData = null, pdfT = '';
  for (const a of atts) {
    const type = String(a.ContentType || a.type || '').toLowerCase(), data = Buffer.from(String(a.Content || a.content || ''), 'base64');
    if (!ALLOWED_FILES.has(type) || !data.length || data.length > 8e6 || !magicOk(type, data)) continue;
    fileId = rid(16); fileName = clean(a.Name || a.name || 'receipt', 100); fileType = type;
    if (type === 'application/pdf') pdfT = (await pdfText(data)) || '';
    if (pdfT && !(itin && itin.itemIds && itin.itemIds.length) && require('./lib/clinical.js').clinical(pdfT)) return json(res, 202, { ok: false, reason: 'not kept' }); /* a patient letter as a PDF: nothing stored */
    if (type === 'application/pdf' && (parsed.amount == null || !parsed.date)) { /* fill gaps from the PDF's text layer; the email body wins where it already parsed */
      const pt = pdfT;
      if (pt) { const pp = parseReceipt(`From: ${sender}
Subject: ${subject}
${pt}`, 'AUD'); parsed = { ...pp, ...Object.fromEntries(Object.entries(parsed).filter(([k, v]) => v != null && v !== '' && !(k === 'category' && v === 'Other'))) }; }
    }
    await db.run('INSERT INTO files(id,user_id,name,type,data) VALUES(?,?,?,?,?)', fileId, u.id, fileName, type, data); fileData = data; break;
  }
  if (!fileId && text) { fileId = rid(16); fileName = 'forwarded-email.txt'; fileType = 'text/plain'; fileData = Buffer.from(text.slice(0, 50000)); await db.run('INSERT INTO files(id,user_id,name,type,data) VALUES(?,?,?,?,?)', fileId, u.id, fileName, 'text/plain', fileData); }
  const id = rid(12);
  try { await matchAttendance(u.id, id, { ...parsed, subject }, `${subject}\n${text.slice(0, 20000)}\n${pdfT.slice(0, 20000)}`, fileData ? { name: fileName, type: fileType, data: fileData } : null); } catch (e) { console.error('attendance match failed', e.message); }
  await db.run('INSERT INTO inbox(id,user_id,vendor,amount,currency,date,category,subject,sender,file_id,file_name,file_type,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, u.id, clean(parsed.vendor || subject, 80), parsed.amount ?? null, clean(parsed.currency || 'AUD', 3), parsed.date || null, parsed.category || 'Other', subject, sender, fileId, fileName, fileType, now());
  return json(res, 200, { ok: true, id });
}

/* A shared trip, /t/<token> and /t/<token>.ics (spec S7, Gate 5.4). No session, no cookie. Unknown, revoked, expired and
   malformed tokens get one identical 404; every answer takes at least SHARE_FLOOR ms, so a miss costs what a hit does.
   60 a minute per network. The token is hashed at once and never logged. */
const SHARE_FLOOR = 80;
async function shareRoute(req, res, p) {
  const t0 = now(), SH = require('./lib/itinerary-share.js'), wait = () => new Promise(r => setTimeout(r, Math.max(0, SHARE_FLOOR - (now() - t0))));
  if (await limited('t:' + netOf(clientIp(req)), 60, 60e3)) { await wait(); res.writeHead(429, { ...SH.HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' }); return res.end('Too many requests'); }
  const m = p.match(/^\/t\/([A-Za-z0-9_-]{1,64})(\.ics)?$/), tok = m && SH.TOKEN_RE.test(m[1]) ? m[1] : 'x'.repeat(24);
  const row = await db.get('SELECT id, user_id, trip_id, options, expires, revoked FROM itin_shares WHERE token_hash=?', SH.sha(tok));
  let out = null;
  if (m && row && !row.revoked && row.expires > now()) {
    const trip = await tripOf(row.user_id, row.trip_id), owner = await db.get('SELECT name FROM users WHERE id=?', row.user_id);
    if (trip && owner) {
      const opts = SH.cleanOptions((() => { try { return JSON.parse(row.options); } catch (e) { return {}; } })());
      const rows = await db.all('SELECT id, kind, status, review, hide_shared, title, provider, provider_ref, start_local, end_local, start_tz, end_tz, start_utc, end_utc, from_name, from_code, from_addr, from_lat, from_lng, to_name, to_code, to_addr, to_lat, to_lng, details, updated FROM itin_items WHERE user_id=? AND trip_id=?', row.user_id, row.trip_id);
      const ING = require('./lib/itinerary-ingest.js'), items = SH.redact(rows.map(r => ({ ...ING.rowToItem({ ...r, reasons: '[]', fields_src: '{}', history: '[]' }), review: r.review, hideShared: !!r.hide_shared, updated: r.updated })), opts);
      const updated = Math.max(0, ...items.map(i => i.updated || 0)) || null;
      out = m[2] ? { type: 'text/calendar; charset=utf-8', body: SH.calendar({ trip, items, opts, ownerName: owner.name }), extra: { 'Content-Disposition': 'attachment; filename="trip.ics"' } }
        : { type: 'text/html; charset=utf-8', body: SH.page({ trip, items, opts, ownerName: owner.name, token: m[1], updated }) };
      await db.run('UPDATE itin_shares SET views=views+1, last_viewed=? WHERE id=?', now(), row.id); /* counts only: no IP, no user agent */
    }
  }
  await wait();
  if (!out) { res.writeHead(404, { ...SH.HEADERS, 'Content-Type': 'text/html; charset=utf-8' }); return res.end(req.method === 'HEAD' ? undefined : SH.GONE); }
  res.writeHead(200, { ...SH.HEADERS, 'Content-Type': out.type, ...(out.extra || {}) }); res.end(req.method === 'HEAD' ? undefined : out.body);
}
/* the network an address belongs to, for the /t/ limit: IPv4 /24, IPv6 /48 */
const netOf = ip => { ip = String(ip || ''); if (ip.includes(':') && !/^::ffff:/i.test(ip)) return ip.split(':').slice(0, 3).join(':'); return ip.replace(/^::ffff:/i, '').split('.').slice(0, 3).join('.'); };

/* A forwarded email -> ingest() (spec 4.8): RawEmail when the provider sends it, else the message rebuilt from the
   parsed fields. Deterministic readers only (never Claude); the reading has its 5 s ceiling, so the webhook answers in
   time. The same limits as an upload: 30 imports an hour, 50 bookings without a trip. Mail from an address not on the
   doctor's list (the account email or one added) never files itself: "New sender". */
async function itineraryFromMail(u, b, { tag, to, subject, sender }) {
  if (await limited('itimp:' + u.id, 30, 3600e3)) return null;
  if (((await db.get('SELECT COUNT(*) n FROM itin_items WHERE user_id=? AND trip_id IS NULL', u.id)).n || 0) >= 50) return null;
  const MM = require('./lib/mime.js'), raw = b.RawEmail ? Buffer.from(String(b.RawEmail), 'utf8') : null;
  const data = raw && MM.looksLikeMessage(raw) ? raw : MM.buildMessage({ from: sender, to, subject, date: b.Date || new Date(now()).toUTCString(), text: b.TextBody || b.text || '', html: b.HtmlBody || '',
    attachments: (Array.isArray(b.Attachments || b.attachments) ? (b.Attachments || b.attachments) : []).map(a => ({ name: a.Name || a.name, type: a.ContentType || a.type, content: a.Content || a.content })) });
  const from = MM.emailOf(sender), acct = String(u.email || '').toLowerCase();
  const senderOk = !!from && (from === acct || !!(await db.get('SELECT 1 FROM itin_senders WHERE user_id=? AND email=?', u.id, from)));
  return require('./lib/itinerary-ingest.js').ingest({ db, now, user: u, input: { name: 'forwarded.eml', type: 'message/rfc822', data: data.subarray(0, 4 * 1024 * 1024) }, trip: null, trips: await tripsOf(u.id), hint: tag ? String(tag).toLowerCase() : null,
    channel: 'forward', sender: from || null, senderOk, mentions: RV.mentions });
}

/* A registration receipt this server received by email at the user's private address, that names the conference and is
   dated from 400 days before it to 7 days after. Since the owner's decision B it does NOT verify on its own: each match
   becomes a pending item on the admin desk (with a private copy of the receipt file, deleted once an admin decides) and the
   review shows "Attended (not verified)" until an admin approves. Client-synced trips are never consulted. */
async function matchAttendance(userId, inboxId, parsed, text, file) {
  if (parsed.category !== 'Registration' || !parsed.date) return 0;
  let n = 0;
  for (const c of (await getConfs()).list) {
    if (c.start > new Date().toISOString().slice(0, 10) || !RV.inWindow(parsed.date, c) || !RV.mentions(text, c)) continue;
    const key = seriesKey(c), year = +c.start.slice(0, 4);
    /* one open item per edition: a second receipt for the same year adds nothing while one waits or was approved */
    if (await db.get("SELECT 1 FROM receipt_checks WHERE user_id=? AND series_key=? AND edition_year=? AND status IN ('pending','approved')", userId, key, year)) continue;
    await db.run('INSERT INTO receipt_checks(id,user_id,series_key,edition_year,conf_id,inbox_id,vendor,amount,currency,receipt_date,subject,file_name,file_type,size,data,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      rid(16), userId, key, year, c.id, inboxId, clean(parsed.vendor, 80) || null, parsed.amount ?? null, clean(parsed.currency || 'AUD', 3), parsed.date, clean(parsed.subject, 200) || null, file ? file.name : null, file ? file.type : null, file ? file.data.length : 0, file ? file.data : null, 'pending', now());
    await db.run("UPDATE reviews SET verify='pending_receipt' WHERE user_id=? AND series_key=? AND edition_year=? AND verify='none'", userId, key, year);
    n++;
  }
  return n;
}

/* ---------- backups (SQLite only; Supabase backs up Postgres) ---------- */
async function backup() {
  try {
    const dir = path.join(DATA, 'backups'); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `hoggy-${new Date().toISOString().slice(0, 10)}.db`);
    if (!fs.existsSync(f)) { await db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`); console.log('backup written', path.basename(f)); }
    fs.readdirSync(dir).filter(x => /^hoggy-\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort().slice(0, -7).forEach(x => fs.unlinkSync(path.join(dir, x)));
  } catch (e) { console.error('backup failed', e.message); }
}
/* ---------- static ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const ICONS = new Set(['icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/og.png']);
const PUBLIC = new Set(['index.html', 'app.js', 'parse.js', 'pack.js', 'stats.js', 'courses.js', 'data/courses/catalogue.json', 'data/courses/sessions.json', 'styles.css', 'lib/series.js', 'lib/coverage.js', 'lib/specialties.js', 'lib/listings.js', 'lib/search.js', 'lib/art.js', 'lib/experiences.js', 'lib/trip.js', 'lib/itinerary.js', 'itin-doors.js', 'itin-share.js', 'data/experiences/experiences.json', 'motion.js', 'fonts/plex-sans-condensed-700.woff2', 'data/conferences.js', 'data/holidays.js', 'data/cpd-nz.js', 'admin.html', 'admin.js']);
const DEMO_BODY = '<body data-demo="1">'; /* the app shows the "Preview" line under You, not over the page */
/* ---------- first load (improve item 3): content hashes, ETags, compression ----------
   Every public file gets a content hash. index.html is rewritten to ask for /app.js?v=<hash> and so on; a request whose
   v= matches the file's hash is cached for a year (immutable), because a new deploy changes the hash and so the URL.
   Anything else (index.html itself, an old or missing v=) is no-cache with an ETag: the browser asks again and gets a
   304 when nothing changed, so a deploy is never hidden behind a stale copy. Text is sent brotli or gzip, compressed
   once per process. */
const ENC_TEXT = /^(text\/|application\/(json|javascript|manifest|xml))|svg/;
function packBody(body, type) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body), hash = sha(buf).slice(0, 16);
  return { body: buf, hash, etag: '"' + hash + '"', type, text: ENC_TEXT.test(type), br: null, gz: null };
}
const pickEnc = req => { const ae = String(req.headers['accept-encoding'] || ''); return /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : ''; };
function encoded(pk, enc) {
  if (!pk.text || !enc || pk.body.length < 1024) return null;
  /* a large body (the conference list): quality 6 at once, quality 11 worked out off the main thread and used once ready */
  const q = n => ({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: n, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: pk.body.length } });
  if (enc === 'br' && !pk.br && pk.body.length > 256e3) { pk.br = zlib.brotliCompressSync(pk.body, q(6)); if (!pk.br11) { pk.br11 = true; zlib.brotliCompress(pk.body, q(11), (e, z) => { if (!e && z.length < pk.br.length) pk.br = z; }); } }
  if (enc === 'br') return pk.br || (pk.br = zlib.brotliCompressSync(pk.body, q(11)));
  return pk.gz || (pk.gz = zlib.gzipSync(pk.body, { level: 9 }));
}
/* send a packed body: 304 when the ETag matches, else the body in the smallest encoding the client takes */
/* r4 (live h1): Server-Timing says how long the app spent on a response, so a slow first byte can be told apart from the
   network. (Vercel's edge re-encodes what it serves, so the brotli level here does not reach the wire there.) */
const appMs = req => req.t0 ? Number(process.hrtime.bigint() - req.t0) / 1e6 : 0;
function sendPacked(req, res, pk, cache, extra = {}) {
  /* a hashed, immutable script or stylesheet: its smallest brotli (quality 11) at once, then kept for the process; with
     no-transform the edge keeps these bytes instead of re-encoding them (live, the edge's own pass was 168 KB for 133) */
  if (/no-transform/.test(cache) && pk.text && pk.body.length > 1024 && pickEnc(req) === 'br' && !pk.q11) { pk.br = zlib.brotliCompressSync(pk.body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: pk.body.length } }); pk.q11 = true; }
  const h = { 'Cache-Control': cache, ETag: pk.etag, Vary: 'Accept-Encoding', ...extra, 'Server-Timing': `app;dur=${appMs(req).toFixed(1)}` };
  if (String(req.headers['if-none-match'] || '').split(/\s*,\s*/).includes(pk.etag)) { res.writeHead(304, h); return res.end(); }
  const enc = pickEnc(req), z = encoded(pk, enc), out = z || pk.body;
  res.writeHead(200, { ...h, 'Content-Type': pk.type, 'Content-Length': out.length, ...(z ? { 'Content-Encoding': enc } : {}) });
  res.end(req.method === 'HEAD' ? undefined : out);
}
const ASSETS = new Map();
function asset(rel) {
  if (!ASSETS.has(rel)) { const f = path.join(__dirname, rel); ASSETS.set(rel, fs.existsSync(f) ? packBody(rel === 'data/courses/catalogue.json' || rel === 'data/courses/sessions.json' ? publicCourseFile(rel) : fs.readFileSync(f), MIME[path.extname(f)] || 'application/octet-stream') : null); }
  return ASSETS.get(rel);
}
/* index.html as served (once per process): its scripts joined, in order, into one /bundle.js?v=<hash> (one request
   instead of 17: on HTTP/1.1 the browser fetched them one after another), the stylesheet at its hashed URL. The files
   themselves stay as they are; each still works on its own (tests, server pages, admin). */
/* Comments that stand on their own lines come out of the bundle (about 19 KB of 135 KB brotli, 0.1 s on slow 4G before
   the first screen). Only a comment that starts a line, ends its own line, and follows a line that ends code (; { } , ( )
   or another such comment) is taken: so nothing inside a multi-line string or HTML template is touched. Comments after
   code on the same line stay. The source files are unchanged. */
function stripLineComments(src) {
  const L = src.split('\n'), out = []; let prevEndsCode = true;
  for (let i = 0; i < L.length; i++) {
    const t = L[i].trim();
    if (prevEndsCode && t.startsWith('//')) continue;
    if (prevEndsCode && t.startsWith('/*')) {
      let j = i, end = L[i].indexOf('*/', L[i].indexOf('/*') + 2);
      while (end < 0 && j + 1 < L.length) { j++; end = L[j].indexOf('*/'); }
      if (end >= 0 && !L[j].slice(end + 2).trim()) { i = j; continue; }
    }
    out.push(L[i]);
    if (t) prevEndsCode = /[;{}(),]$/.test(t) || /^'use strict';?$/.test(t);
  }
  return out.join('\n');
}
let INDEX_SRC = null; const INDEX_PACK = { t: null, pk: null };
function indexSource() {
  if (INDEX_SRC) return INDEX_SRC;
  let t = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const tags = [...t.matchAll(/<script src="\/?([a-z0-9/._-]+\.js)"><\/script>\n?/g)].filter(m => PUBLIC.has(m[1]) && fs.existsSync(path.join(__dirname, m[1])));
  if (tags.length) {
    const b = packBody(stripLineComments(tags.map(m => fs.readFileSync(path.join(__dirname, m[1]), 'utf8')).join('\n;\n')), MIME['.js']); ASSETS.set('bundle.js', b);
    tags.forEach(m => { t = t.replace(m[0], ''); });
    t = t.replace('</head>', `<script src="/bundle.js?v=${b.hash}" defer></script>\n</head>`);
  }
  return (INDEX_SRC = t.replace(/(href)="\/?([a-z0-9/._-]+\.css)"/g, (m, attr, rel) => { const a = PUBLIC.has(rel) && asset(rel); return a ? `${attr}="/${rel}?v=${a.hash}"` : m; }));
}
const assetCache = (rel, v, a) => v && v === a.hash ? 'public, max-age=31536000, immutable, no-transform' : rel.startsWith('fonts/') ? 'public, max-age=31536000, immutable' : ICONS.has(rel) ? 'public, max-age=86400' : 'no-cache';

/* the bundled course files (the app's fallback on a static host): served without the curator notes, built once */
const COURSE_FILES = new Map();
function publicCourseFile(rel) {
  if (!COURSE_FILES.has(rel)) { const j = JSON.parse(fs.readFileSync(path.join(__dirname, rel), 'utf8')); COURSE_FILES.set(rel, Buffer.from(JSON.stringify(rel.endsWith('catalogue.json') ? HC.publicCatalogue(j) : { generated: j.generated, sessions: (j.sessions || []).map(HC.publicSession) }))); }
  return COURSE_FILES.get(rel);
}
/* the itinerary's airport and place tables: fetched by the app only when a trip page opens (never in the first load),
   gzipped once per process, cached for a day */
const ITIN_DATA = new Map();
function itinData(req, res, rel) {
  let d = ITIN_DATA.get(rel);
  if (!d) { const body = fs.readFileSync(path.join(__dirname, rel)); ITIN_DATA.set(rel, d = { body, gz: zlib.gzipSync(body), etag: '"' + sha(body).slice(0, 20) + '"' }); }
  if (req.headers['if-none-match'] === d.etag) { res.writeHead(304, { ETag: d.etag }); return res.end(); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=86400', ETag: d.etag, Vary: 'Accept-Encoding', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
  res.end(req.method === 'HEAD' ? undefined : gz ? d.gz : d.body);
}
function serveStatic(req, res, url) {
  let rel; try { rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html'; } catch (e) { return html(req, res, 400, PAGES.notFound(req)); }
  if (rel === 'favicon.ico') rel = 'icons/icon-192.png';
  if (rel === 'data/airports.json' || rel === 'data/place-tz.json') return itinData(req, res, rel);
  /* anything else is the friendly 404 page (the API answers JSON 404s itself) */
  if (rel === 'bundle.js') indexSource(); /* built with index.html */
  if (!PUBLIC.has(rel) && !ICONS.has(rel) && !(rel === 'bundle.js' && ASSETS.get(rel))) return html(req, res, 404, PAGES.notFound(req));
  if (rel === 'index.html') {
    let t = indexSource().replace(/%ORIGIN%/g, PAGES.originOf(req)); if (DEMO) t = t.replace('<body>', DEMO_BODY); if (SW_OFF()) t = t.replace('</head>', '<meta name="hoggy-sw" content="off">\n</head>');
    return sendPacked(req, res, INDEX_PACK.t === t ? INDEX_PACK.pk : Object.assign(INDEX_PACK, { t, pk: packBody(t, MIME['.html']) }).pk, 'no-cache', { 'Vercel-CDN-Cache-Control': 'public, max-age=300, stale-while-revalidate=86400' }); /* r4: the edge answers the page (a deploy purges it), no function round trip */
  }
  const a = asset(rel); if (!a) return html(req, res, 404, PAGES.notFound(req));
  return sendPacked(req, res, a, assetCache(rel, url.searchParams.get('v'), a));
}

function html(req, res, code, body, extra = {}) { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...extra }); res.end(req.method === 'HEAD' ? undefined : body); }
const send = (req, res, type, body, cache = 'no-cache') => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache }); res.end(req.method === 'HEAD' ? undefined : body); };
/* the database, but never for longer than `ms` (crawl files and listing pages should not hang on a slow database) */
const readyWithin = ms => Promise.race([whenReady(), new Promise((_, rej) => setTimeout(() => rej(new Error('database slow')), ms).unref())]);
/* Public HTML pages rendered on the server from the bundled data (lib/pages.js). true when this request was answered. */
async function pages(req, res, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/';
  if (p === '/privacy') return html(req, res, 200, PAGES.privacy(req)), true;
  if (p === '/terms') return html(req, res, 200, PAGES.terms(req)), true;
  if (p === '/about') { let n = null; try { n = listCounts(await Promise.race([getConfs(), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 1500).unref())])); } catch (e) { }
    try { if (n) n = { ...n, courseSessions: getCourses().totals.sessions }; } catch (e) { } /* G2 (r3): the one course-dates number, as Home and Courses count it */ /* slow database: the bundled counts */ return html(req, res, 200, PAGES.about(req, n)), true; }
  if (p === '/robots.txt') return send(req, res, 'text/plain; charset=utf-8', PAGES.robots(req)), true;
  if (p === '/manifest.webmanifest') return send(req, res, 'application/manifest+json; charset=utf-8', PAGES.manifest(), 'public, max-age=3600'), true;
  if (p === '/sitemap.xml') {
    let extra = []; /* organiser listings approved at the admin desk, when the database answers quickly */
    try { await readyWithin(1500); extra = (await db.all("SELECT json FROM conferences WHERE source='organiser-submitted' AND status='published'")).map(r => JSON.parse(r.json)); } catch (e) { }
    return send(req, res, 'application/xml; charset=utf-8', PAGES.sitemap(req, extra)), true;
  }
  let m;
  if ((m = p.match(/^\/conferences\/([a-z0-9-]{1,80})$/))) {
    let c = PAGES.bundle().byId.get(m[1]);
    if (!c) { /* an organiser listing lives only in the database */
      try { await readyWithin(8000); const r = await db.get("SELECT json, status FROM conferences WHERE id=? AND status IN ('published','flagged')", m[1]); c = r ? JSON.parse(r.json) : null; }
      catch (e) { console.error('listing lookup failed', e.message); return html(req, res, 503, PAGES.trouble(req), { 'Retry-After': '60' }), true; }
    }
    return c ? html(req, res, 200, PAGES.conferencePage(req, c)) : html(req, res, 404, PAGES.notFound(req, 'Listing not found')), true;
  }
  if ((m = p.match(/^\/courses\/([a-z0-9-]{1,60})$/))) { const body = PAGES.coursePage(req, m[1]); return body ? html(req, res, 200, body) : html(req, res, 404, PAGES.notFound(req, 'Course not found')), true; }
  return false;
}
async function handler(req, res) {
  req.t0 = process.hrtime.bigint(); /* Server-Timing app;dur (r4: tell our time from the network's) */
  secHeaders(res);
  let url = null;
  try {
    url = new URL(req.url, 'http://x');
    const p = url.pathname, dynamic = p === '/healthz' || p.startsWith('/api/') || p.startsWith('/t/');
    /* /api/courses serves bundled files only, so it never waits for (or fails on) the database (hotfix 39ee6e2) */
    if (dynamic && p !== '/api/courses') {
      try { await whenReady(); } catch (e) {
        console.error('startup failed', e.message);
        if (p === '/api/conferences' && req.method === 'GET') return bundledConfs(res, req, url); /* the public list still works */
        return err(res, 503, 'database unavailable, try again shortly');
      }
      if (now() - lastHk > 600e3) housekeep();
    }
    if (p === '/healthz') { const n = (await db.get("SELECT COUNT(*) n FROM conferences WHERE status='published'")).n; return json(res, 200, { ok: true, db: db.kind, conferences: n, reader: await ITIN_READER.quickMode(1500), ...(ITIN_READER.reason() ? { readerReason: ITIN_READER.reason() } : {}) }); /* within 2 s: "testing" while the self-test runs on (review r8, fix 8) */ }
    if (p.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (p.startsWith('/t/')) return await shareRoute(req, res, p); /* a shared trip (slice 6) */
    if (await pages(req, res, url)) return;
    if (SW_ROUTES[p]) return SW_ROUTES[p](req, res); /* the service worker and its kill switch (itinerary slice 7) */
    serveStatic(req, res, url);
  } catch (e) {
    if (e && e.code === 413) return err(res, 413, 'payload too large');
    if (e && e.code === 400) return err(res, 400, e.message);
    console.error(e);
    if (res.headersSent) return res.end();
    /* a page request gets the friendly page; the API keeps JSON */
    if (url && !url.pathname.startsWith('/api/') && url.pathname !== '/healthz') return html(req, res, 500, PAGES.trouble(req));
    err(res, 500, 'server error');
  }
}
/* Startup begins at module load, i.e. once per process or serverless cold start.
   `node server.js` listens; require('./server.js') only exports the handler (api/index.js uses it on Vercel). */
whenReady().catch(e => console.error('startup failed (will retry on the next request):', e.message));
/* the itinerary reader's mode ("worker" or "inline", with the reason), shown in /healthz (review r5b, fix 1; slice 4 makes the self-test lazy) */
const ITIN_READER = require('./lib/itinerary-worker.js'); /* the self-test runs lazily, inside the first request that needs it (see the file) */
const server = http.createServer(handler);
if (require.main === module) server.listen(PORT, HOST, () => {
  console.log(`Hoggy running at http://${HOST}:${PORT} (${PG ? `postgres, schema ${db.schema}` : 'sqlite ' + path.join(DATA, 'hoggy.db')})`);
  console.log(`Inbound email webhook: POST /api/inbound/email with header X-Hoggy-Secret (${process.env.HOGGY_INBOUND_SECRET ? 'HOGGY_INBOUND_SECRET' : PG ? 'meta.inbound_secret in the database' : 'see ' + secretFile}); mail domain ${MAIL_DOMAIN}${MAIL_LIVE ? '' : ' (address hidden in the app: HOGGY_MAIL_LIVE is not 1)'}`);
});
module.exports = { stripLineComments, handler, server, ready: whenReady, db };
