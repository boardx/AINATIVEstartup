-- Historical facts are appendable and retain their evidence. No personal
-- contacts or employment guesses are stored here.
CREATE TABLE IF NOT EXISTS company_facts (
  domain TEXT NOT NULL REFERENCES companies(domain),
  kind TEXT NOT NULL CHECK(kind IN ('team','funding','valuation')),
  value NOT NULL,
  as_of TEXT NOT NULL,
  detail TEXT,
  source TEXT NOT NULL,
  checked TEXT NOT NULL,
  CHECK ((kind='team' AND typeof(value)='text') OR (kind<>'team' AND typeof(value)='integer' AND value>0 AND length(as_of)=10)),
  PRIMARY KEY(domain,kind,as_of,source)
);
CREATE INDEX IF NOT EXISTS facts_by_type ON company_facts(kind,domain,as_of DESC);
CREATE TABLE IF NOT EXISTS incubator_reviews (
  id TEXT PRIMARY KEY REFERENCES incubator_leads(id),
  result TEXT NOT NULL CHECK(result IN ('found','no-list','inactive','unresolved','other')),
  note TEXT NOT NULL,
  source TEXT, extra TEXT,
  programs TEXT NOT NULL CHECK(json_valid(programs) AND json_type(programs)='array'),
  checked TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS suggested_peers (
  domain TEXT PRIMARY KEY REFERENCES companies(domain),
  matches TEXT NOT NULL CHECK(json_valid(matches) AND json_type(matches)='array'),
  method TEXT NOT NULL
);
CREATE VIEW IF NOT EXISTS peer_links AS
  SELECT p.domain, json_extract(j.value,'$.slug') AS rival_slug,
    json_extract(j.value,'$.topic') AS shared_task, j.key+1 AS rank, p.method
  FROM suggested_peers p, json_each(p.matches) j;
