-- Rotating primary verification, isolated from the public company master.
CREATE TABLE IF NOT EXISTS enrich_primary(
 revision TEXT NOT NULL, feed TEXT NOT NULL, id TEXT NOT NULL, external_id TEXT NOT NULL,
 url TEXT NOT NULL, priority INTEGER NOT NULL, token TEXT, due INTEGER NOT NULL DEFAULT 0,
 attempted INTEGER, checked INTEGER, issue TEXT, card TEXT CHECK(card IS NULL OR json_valid(card)),
 PRIMARY KEY(revision,feed,id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS primary_due ON enrich_primary(revision,feed,due,priority,id);
INSERT OR IGNORE INTO enrich_primary(revision,feed,id,external_id,url,priority)
 SELECT p.version,'profile',p.id,json_extract(j.value,'$.externalId'),json_extract(j.value,'$.source'),
 CASE WHEN p.id='org-furtherai-com' THEN 0 WHEN p.ai=1 AND json_extract(j.value,'$.year')>=2024 THEN 1
 WHEN p.ai=1 THEN 2 WHEN json_extract(j.value,'$.year')>=2024 THEN 3 ELSE 4 END
 FROM directory_profiles p JOIN directory_meta m ON p.version=m.version AND m.id=1,json_each(p.links) j
 WHERE (p.kinds & 1)<>0 AND json_extract(j.value,'$.kind')='yc'
 AND json_extract(j.value,'$.source') LIKE 'https://www.ycombinator.com/companies/%';
