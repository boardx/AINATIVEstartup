CREATE TABLE memberships (
  domain TEXT NOT NULL REFERENCES companies(domain),
  program TEXT NOT NULL, region TEXT NOT NULL, year INTEGER NOT NULL CHECK(year BETWEEN 2024 AND 2100),
  batch TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, proof TEXT,
  aiBasis TEXT NOT NULL CHECK(aiBasis IN ('cohort','product')),
  checked TEXT NOT NULL,
  PRIMARY KEY(domain,program,year,batch)
);
CREATE INDEX by_cohort ON memberships(program, year);
CREATE INDEX by_region ON memberships(region,year);
CREATE TABLE incubator_leads (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, website TEXT, source TEXT NOT NULL,
  country TEXT, kind TEXT NOT NULL
);
CREATE VIEW cohort_directory AS
SELECT c.name,c.website,c.sector,c.summary,c.funding,c.round,c.announced,c.fundingUrl,c.backer,
       m.program,m.year,m.batch,m.region,m.aiBasis,m.source AS membershipSource,m.proof,c.source AS businessSource,m.checked
FROM memberships m JOIN companies c ON c.domain=m.domain;
