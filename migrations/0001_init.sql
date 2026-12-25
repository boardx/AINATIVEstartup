CREATE TABLE companies (
  slug TEXT PRIMARY KEY, name TEXT NOT NULL, website TEXT NOT NULL,
  domain TEXT NOT NULL UNIQUE, summary TEXT NOT NULL, sector TEXT NOT NULL,
  source TEXT NOT NULL, backer TEXT, funding INTEGER CHECK (funding > 0),
  round TEXT, announced TEXT, fundingUrl TEXT,
  origin TEXT NOT NULL CHECK (origin IN ('curated','wikidata')),
  checked TEXT NOT NULL, added TEXT NOT NULL DEFAULT CURRENT_DATE,
  CHECK (funding IS NULL OR (announced IS NOT NULL AND fundingUrl IS NOT NULL))
);
CREATE INDEX companies_sector ON companies(sector);
CREATE INDEX companies_announcement ON companies(announced DESC);
CREATE TABLE events (
  domain TEXT NOT NULL REFERENCES companies(domain),
  date TEXT NOT NULL, text TEXT NOT NULL, url TEXT NOT NULL,
  PRIMARY KEY (domain, date)
);
CREATE TABLE syncs (
  id INTEGER PRIMARY KEY, finished TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  state TEXT NOT NULL, seen INTEGER NOT NULL, added INTEGER NOT NULL
);
CREATE TABLE daily (
  day TEXT PRIMARY KEY DEFAULT CURRENT_DATE, requests INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0, generated INTEGER NOT NULL DEFAULT 0,
  no_match INTEGER NOT NULL DEFAULT 0, helpful INTEGER NOT NULL DEFAULT 0,
  poor INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE interests (
  email TEXT PRIMARY KEY, plan TEXT NOT NULL CHECK (plan IN ('team','studio')),
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, receipt TEXT UNIQUE NOT NULL
);
CREATE INDEX expiry ON interests(created);
