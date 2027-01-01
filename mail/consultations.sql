-- No sender, content, provider message id, account id or checkout data.
CREATE TABLE IF NOT EXISTS agent_consultations (
  ticket TEXT PRIMARY KEY REFERENCES inbox(ticket) ON DELETE CASCADE,
  matched INTEGER NOT NULL CHECK(matched BETWEEN 0 AND 3),
  model INTEGER NOT NULL CHECK(model IN (0,1)),
  plan TEXT CHECK(plan in ('team','studio')),
  external_test INTEGER NOT NULL CHECK(external_test IN (0,1))
);
