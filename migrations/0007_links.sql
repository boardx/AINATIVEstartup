-- Signed Stripe snapshots. Only billing identifiers, normalized state and dates are retained.
CREATE TABLE link_sessions (
 scope TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES billing_orders(id), session TEXT NOT NULL,
 customer TEXT NOT NULL, sub TEXT NOT NULL, paid INTEGER NOT NULL, failed INTEGER NOT NULL,
 PRIMARY KEY(scope,order_id), UNIQUE(scope,session), UNIQUE(scope,sub)
);
CREATE TABLE link_subscriptions (
 scope TEXT NOT NULL, sub TEXT NOT NULL, customer TEXT NOT NULL, price TEXT NOT NULL,
 status TEXT NOT NULL, invoice TEXT NOT NULL, until_ts INTEGER NOT NULL, ending INTEGER NOT NULL,
 stamp INTEGER NOT NULL, priority INTEGER NOT NULL, PRIMARY KEY(scope,sub)
);
CREATE TABLE link_invoices (
 scope TEXT NOT NULL, invoice TEXT NOT NULL, customer TEXT NOT NULL, sub TEXT NOT NULL,
 price TEXT NOT NULL, status TEXT NOT NULL, until_ts INTEGER NOT NULL, stamp INTEGER NOT NULL,
 PRIMARY KEY(scope,invoice)
);
CREATE TABLE link_holds (
 scope TEXT NOT NULL, reference TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(scope,reference)
);
CREATE TABLE link_payments (
 scope TEXT NOT NULL, invoice TEXT NOT NULL, intent TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(scope,invoice,intent)
);
CREATE INDEX link_payment_intent ON link_payments(scope,intent);
CREATE TABLE link_exceptions (
 scope TEXT NOT NULL,event TEXT NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(scope,event)
);
