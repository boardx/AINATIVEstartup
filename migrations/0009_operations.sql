-- Only operational data. Never exported into the public startup database.
CREATE TABLE agent_briefs (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES billing_orders(id),
  question TEXT NOT NULL CHECK(length(question) BETWEEN 10 AND 600),
  role TEXT NOT NULL, buyer TEXT NOT NULL, days INTEGER NOT NULL,
  volume INTEGER NOT NULL, source TEXT NOT NULL, qualified INTEGER NOT NULL,
  plan TEXT NOT NULL CHECK(plan IN ('team','studio')), usd INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','queued','running','delivered','failed','expired')),
  created INTEGER NOT NULL DEFAULT (unixepoch()), expires INTEGER NOT NULL DEFAULT (unixepoch()+2592000),
  next_attempt INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
  lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0, error TEXT, report TEXT,
  delivered INTEGER, opened INTEGER
);
CREATE UNIQUE INDEX brief_open_account ON agent_briefs(scope,account_id)
 WHERE status IN ('waiting','queued','running');
CREATE INDEX brief_due ON agent_briefs(scope,status,next_attempt,lease_until);
CREATE INDEX brief_expiry ON agent_briefs(expires);
CREATE INDEX brief_account ON agent_briefs(scope,account_id,created);
-- Revenue and ownership remain in the signed billing tables, not in analytics.
CREATE TABLE operating_runs (
  tick INTEGER PRIMARY KEY, started INTEGER NOT NULL DEFAULT(unixepoch()), finished INTEGER,
  state TEXT NOT NULL DEFAULT 'running', source_state TEXT NOT NULL DEFAULT 'idle',
  delivered INTEGER NOT NULL DEFAULT 0, retried INTEGER NOT NULL DEFAULT 0, stalled INTEGER NOT NULL DEFAULT 0,
  payment_flags INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE acquisition_daily (
  day TEXT NOT NULL DEFAULT CURRENT_DATE, source TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0, previews INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day,source)
);
-- Isolated scheduler drill, never an account, lead or order.
CREATE TABLE recovery_probes(
  day TEXT PRIMARY KEY DEFAULT CURRENT_DATE NOT NULL,
  started INTEGER NOT NULL DEFAULT (unixepoch()),
  lease_until INTEGER NOT NULL DEFAULT (unixepoch()+180),
  recovered INTEGER,
  matches INTEGER NOT NULL DEFAULT 0
);
