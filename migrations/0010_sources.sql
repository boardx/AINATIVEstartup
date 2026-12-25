-- Operational provenance only. These rows are never part of the editorial snapshot.
CREATE TABLE source_status (
  source TEXT PRIMARY KEY NOT NULL,
  next_run INTEGER NOT NULL,
  lease_until INTEGER NOT NULL DEFAULT 0,
  token TEXT,
  last_attempt INTEGER,
  last_ok INTEGER,
  failures INTEGER NOT NULL DEFAULT 0,
  last_seen INTEGER NOT NULL DEFAULT 0,
  last_added INTEGER NOT NULL DEFAULT 0,
  feed TEXT
);

-- A release is not a financing announcement or a verified company milestone.
CREATE TABLE source_news (
  domain TEXT NOT NULL REFERENCES companies(domain),
  version TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  feed TEXT NOT NULL,
  observed INTEGER NOT NULL,
  PRIMARY KEY (domain,version)
);
CREATE INDEX source_news_recent ON source_news(date DESC,observed DESC);
