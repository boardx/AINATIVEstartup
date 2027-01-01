-- Private, independent D1. No grants, secrets, user accounts or shared app tables.
CREATE TABLE IF NOT EXISTS controls (
  id INTEGER PRIMARY KEY CHECK(id=1),
  service_replies INTEGER NOT NULL DEFAULT 0 CHECK(service_replies IN (0,1)),
  daily_limit INTEGER NOT NULL DEFAULT 3 CHECK(daily_limit BETWEEN 0 AND 3)
);
INSERT OR IGNORE INTO controls(id) VALUES(1);

CREATE TABLE IF NOT EXISTS inbox (
  ticket TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL UNIQUE,
  created INTEGER NOT NULL DEFAULT (unixepoch()),
  recipient TEXT NOT NULL CHECK(recipient IN ('hello','support')),
  source TEXT NOT NULL CHECK(source IN ('probe','customer')),
  sender TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  topic TEXT NOT NULL, draft_subject TEXT NOT NULL, draft_text TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('draft','stopped','held','sending','accepted','failed','uncertain')),
  reason TEXT,
  attempted INTEGER, replied INTEGER, receipt TEXT
);
CREATE INDEX IF NOT EXISTS ix_inbox_created ON inbox(created);
CREATE INDEX IF NOT EXISTS ix_inbox_limit ON inbox(source,attempted);
CREATE INDEX IF NOT EXISTS ix_inbox_sender ON inbox(sender,attempted);

-- Suppression survives content retention. No customer email, subject or body here.
CREATE TABLE IF NOT EXISTS suppressions (sender_key TEXT PRIMARY KEY, stopped INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE TABLE IF NOT EXISTS probes (
  nonce TEXT PRIMARY KEY,
  started INTEGER NOT NULL DEFAULT (unixepoch()),
  ticket TEXT UNIQUE, inbound INTEGER, returned INTEGER, threaded INTEGER,
  CONSTRAINT return_requires_inbound CHECK (returned IS NULL OR inbound IS NOT NULL)
);

CREATE VIEW IF NOT EXISTS mail_daily AS
SELECT date(created,'unixepoch') AS day, source, recipient, topic, state, reason, count(*) AS messages
FROM inbox GROUP BY day,source,recipient,topic,state,reason;
