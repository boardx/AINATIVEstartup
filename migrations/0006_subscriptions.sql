-- Operational data only. Customer identity is bound to the passkey account, never to a checkout email.
CREATE TABLE billing_customers (
  scope TEXT NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id),
  customer TEXT, PRIMARY KEY(scope,account_id), UNIQUE(scope,customer)
);
CREATE TABLE billing_orders (
  id TEXT PRIMARY KEY NOT NULL, scope TEXT NOT NULL, account_id TEXT NOT NULL,
  plan TEXT NOT NULL CHECK(plan IN ('team','studio')), price TEXT NOT NULL,
  origin TEXT NOT NULL, tag TEXT NOT NULL, consent_at INTEGER NOT NULL DEFAULT(unixepoch()),
  session TEXT UNIQUE, subscription TEXT UNIQUE, last_event TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  paid_until INTEGER, cancel_at_end INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT(unixepoch()),
  FOREIGN KEY(scope,account_id) REFERENCES billing_customers(scope,account_id)
);
CREATE UNIQUE INDEX billing_one_pending_or_subscribed ON billing_orders(scope,account_id)
 WHERE status NOT IN ('canceled','expired','failed');
CREATE INDEX billing_owner ON billing_orders(scope,account_id,consent_at DESC);
CREATE TABLE billing_events (
  scope TEXT NOT NULL, event TEXT NOT NULL, kind TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES billing_orders(id),
  processed INTEGER NOT NULL DEFAULT(unixepoch()), PRIMARY KEY(scope,event)
);
CREATE TABLE agent_usage (
  scope TEXT NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id),
  day TEXT NOT NULL DEFAULT CURRENT_DATE, attempts INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(scope,account_id,day)
);
