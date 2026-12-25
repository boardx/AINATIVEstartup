-- Signals are public source references, never leads, contacts, consent or revenue.
CREATE TABLE demand_checks (
  source TEXT PRIMARY KEY, next_run INTEGER NOT NULL, lease_until INTEGER NOT NULL DEFAULT 0,
  lease TEXT, attempted INTEGER, success INTEGER, failures INTEGER NOT NULL DEFAULT 0,
  candidates INTEGER NOT NULL DEFAULT 0, relevant INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE demand_signals (
  url TEXT PRIMARY KEY, source TEXT NOT NULL, topic TEXT NOT NULL,
  published INTEGER NOT NULL, observed INTEGER NOT NULL, expires INTEGER NOT NULL,
  score INTEGER NOT NULL, channel_hint INTEGER NOT NULL, deadline INTEGER
);
CREATE INDEX signal_expiration ON demand_signals(expires);
CREATE TABLE demand_history (
  day TEXT NOT NULL DEFAULT CURRENT_DATE, source TEXT NOT NULL, runs INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0, clean_candidates INTEGER NOT NULL DEFAULT 0,
  first_seen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,source)
);
-- Self-reported information is not proof of who paid.
ALTER TABLE agent_briefs ADD COLUMN locale TEXT NOT NULL DEFAULT 'zh' CHECK(locale IN ('zh','en'));
ALTER TABLE agent_briefs ADD COLUMN campaign TEXT NOT NULL DEFAULT 'organic';
ALTER TABLE agent_briefs ADD COLUMN referral TEXT;
