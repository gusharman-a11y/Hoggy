-- Hoggy: Postgres schema, step 5 (after 004). Schema `hoggy`. The itinerary (docs/pm/itinerary-spec.md section 4).
-- Idempotent. The server runs it on a cold start whenever its hash differs from hoggy.meta key 'schema_hash:005', under the
-- same advisory lock as 001 to 004. Running it twice is harmless.
--   itin_sources: one row per thing received (forwarded email, upload, paste, typed). content_hash is unique per user, so
--                 the same email twice is a no-op. file_id is the stored original in hoggy.files. purge_after: retention.
--   itin_items:   one row per booking leg, stay, conference day block, hire car, train, transfer. trip_id is the client
--                 trip id from the synced state (null = unfiled). Times are stored as printed: local wall time plus the
--                 IANA zone of the place; start_utc and end_utc are worked out on write (null for dates, or when the zone
--                 is unknown). reasons, details, fields_src and history are JSON text. version: optimistic edits (409).
--   itin_shares:  read-only share links. Only the SHA-256 of the token is stored. One active link per trip.
--   itin_senders: addresses a user forwards from (seeded with the account email).
--   users.itin_reader: null not asked, 'on', 'off' (Claude reading, opt-in).
-- Security as in 001: RLS ON with no policies; nothing for PUBLIC, anon or authenticated. Every query in server.js filters
-- by the caller's user_id.

ALTER TABLE hoggy.users ADD COLUMN IF NOT EXISTS itin_reader TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_itin_reader' AND conrelid = 'hoggy.users'::regclass) THEN
    ALTER TABLE hoggy.users ADD CONSTRAINT users_itin_reader CHECK (itin_reader IS NULL OR itin_reader IN ('on', 'off'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS hoggy.itin_sources(
  id TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES hoggy.users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CONSTRAINT itin_sources_channel CHECK (channel IN ('forward', 'upload', 'paste', 'manual')),
  kind TEXT NOT NULL CONSTRAINT itin_sources_kind CHECK (kind IN ('email', 'eml', 'ics', 'pkpass', 'pdf', 'image', 'text')),
  sender TEXT, sender_domain TEXT, orig_sender TEXT, orig_domain TEXT,
  subject TEXT CONSTRAINT itin_sources_subject CHECK (subject IS NULL OR length(subject) <= 200),
  msg_date BIGINT,
  content_hash TEXT NOT NULL,
  file_id TEXT,
  hint_tag TEXT,
  parser TEXT,
  status TEXT NOT NULL DEFAULT 'parsed' CONSTRAINT itin_sources_status CHECK (status IN ('parsed', 'no_items', 'unread', 'failed')),
  created BIGINT NOT NULL, purge_after BIGINT,
  UNIQUE(user_id, content_hash));

CREATE TABLE IF NOT EXISTS hoggy.itin_items(
  id TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES hoggy.users(id) ON DELETE CASCADE,
  trip_id TEXT,
  kind TEXT NOT NULL CONSTRAINT itin_items_kind CHECK (kind IN ('flight', 'stay', 'event', 'car', 'rail', 'bus', 'ferry', 'transfer', 'other')),
  status TEXT NOT NULL DEFAULT 'active' CONSTRAINT itin_items_status CHECK (status IN ('active', 'cancelled')),
  review INTEGER NOT NULL DEFAULT 0 CONSTRAINT itin_items_review CHECK (review IN (0, 1)),
  reasons TEXT NOT NULL DEFAULT '[]',
  confidence TEXT NOT NULL DEFAULT 'high' CONSTRAINT itin_items_confidence CHECK (confidence IN ('high', 'medium', 'low')),
  title TEXT, provider TEXT, provider_ref TEXT,
  dedupe_key TEXT,
  start_local TEXT, end_local TEXT, start_tz TEXT, end_tz TEXT, start_utc BIGINT, end_utc BIGINT,
  from_name TEXT, from_code TEXT, from_addr TEXT, from_lat DOUBLE PRECISION, from_lng DOUBLE PRECISION,
  to_name TEXT, to_code TEXT, to_addr TEXT, to_lat DOUBLE PRECISION, to_lng DOUBLE PRECISION,
  details TEXT NOT NULL DEFAULT '{}',
  fields_src TEXT NOT NULL DEFAULT '{}',
  first_source_id TEXT, source_id TEXT,
  history TEXT NOT NULL DEFAULT '[]',
  hide_shared INTEGER NOT NULL DEFAULT 0,
  receipt_ref TEXT,
  created BIGINT NOT NULL, updated BIGINT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS itin_items_user_trip ON hoggy.itin_items(user_id, trip_id);
CREATE INDEX IF NOT EXISTS itin_items_user_dedupe ON hoggy.itin_items(user_id, dedupe_key);

CREATE TABLE IF NOT EXISTS hoggy.itin_shares(
  id TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES hoggy.users(id) ON DELETE CASCADE,
  trip_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  options TEXT NOT NULL DEFAULT '{}',
  created BIGINT NOT NULL, expires BIGINT NOT NULL, revoked BIGINT,
  views INTEGER NOT NULL DEFAULT 0, last_viewed BIGINT);
CREATE UNIQUE INDEX IF NOT EXISTS itin_shares_one_active ON hoggy.itin_shares(user_id, trip_id) WHERE revoked IS NULL;

CREATE TABLE IF NOT EXISTS hoggy.itin_senders(
  user_id BIGINT NOT NULL REFERENCES hoggy.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  created BIGINT NOT NULL,
  PRIMARY KEY(user_id, email));

ALTER TABLE hoggy.itin_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE hoggy.itin_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE hoggy.itin_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE hoggy.itin_senders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hoggy.itin_sources, hoggy.itin_items, hoggy.itin_shares, hoggy.itin_senders FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA hoggy FROM PUBLIC;
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON hoggy.itin_sources, hoggy.itin_items, hoggy.itin_shares, hoggy.itin_senders FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA hoggy FROM %I', r);
    END IF;
  END LOOP;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    GRANT ALL ON hoggy.itin_sources, hoggy.itin_items, hoggy.itin_shares, hoggy.itin_senders TO postgres;
  END IF;
END $$;
