CREATE TABLE link_refs (
  scope TEXT NOT NULL, digest TEXT NOT NULL, sub TEXT NOT NULL,
  PRIMARY KEY(scope,digest)
);
CREATE INDEX link_refs_by_subscription ON link_refs(scope,sub);
CREATE INDEX link_invoice_subscription ON link_invoices(scope,sub);
