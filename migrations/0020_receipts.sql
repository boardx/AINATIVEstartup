-- Transactional notices only. No marketing opt-in. No addresses in outbox.
CREATE TABLE IF NOT EXISTS receipt_controls (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1))
);
INSERT OR IGNORE INTO receipt_controls(singleton) VALUES (1);
CREATE TABLE IF NOT EXISTS receipt_contacts (
  order_id TEXT PRIMARY KEY REFERENCES billing_orders(id) ON DELETE CASCADE,
  address TEXT NOT NULL CHECK(length(address) BETWEEN 3 AND 254),
  locale TEXT NOT NULL CHECK(locale IN ('zh','en')),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE IF NOT EXISTS receipt_outbox (
  order_id TEXT NOT NULL REFERENCES billing_orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('payment','report')),
  resource TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','accepted','uncertain','suppressed','failed')),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  due INTEGER NOT NULL DEFAULT(unixepoch()), attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(order_id,kind,resource)
);
CREATE INDEX IF NOT EXISTS receipt_due ON receipt_outbox(state,due);
CREATE VIEW IF NOT EXISTS receipt_eligible AS
 SELECT o.id AS order_id,o.scope,o.price,o.account_id,o.plan,c.address,c.locale,b.invoice,i.stamp
 FROM receipt_contacts c JOIN billing_orders o ON c.order_id=o.id
 JOIN link_sessions s ON s.scope=o.scope AND s.order_id=o.id AND s.session=o.session AND s.sub=o.subscription
 JOIN link_subscriptions b ON b.scope=s.scope AND b.customer=s.customer AND b.sub=s.sub AND b.price=o.price
 JOIN link_invoices i ON i.scope=s.scope AND i.sub=s.sub AND i.customer=s.customer AND i.invoice=b.invoice AND i.price=o.price
 WHERE (SELECT enabled FROM receipt_controls WHERE singleton=1)=1
   AND o.status='active' AND s.paid=1 AND s.failed=0 AND b.status='active' AND i.status='paid'
   AND min(o.paid_until,b.until_ts,i.until_ts)>unixepoch();
