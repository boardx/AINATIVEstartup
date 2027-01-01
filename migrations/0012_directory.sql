-- Each upload is a new, invisible revision until its manifest is activated.
-- The original editorial tables keep serving signed-in and legacy clients.
CREATE TABLE directory_meta(
 id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL, stats TEXT NOT NULL CHECK(json_valid(stats))
);
CREATE TABLE directory_profiles(
 version TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, slug TEXT,
 website TEXT, summary TEXT, location TEXT, status TEXT, teamSize INTEGER, founded INTEGER,
 ai INTEGER NOT NULL CHECK(ai IN (0,1)), aiBasis TEXT, tags TEXT NOT NULL CHECK(json_valid(tags)),
 links TEXT NOT NULL CHECK(json_valid(links) AND json_array_length(links)>0),
 checked TEXT NOT NULL, search TEXT NOT NULL, kinds INTEGER NOT NULL, stamp INTEGER NOT NULL, priority INTEGER NOT NULL,
 PRIMARY KEY(version,id)
) WITHOUT ROWID;
CREATE INDEX directory_order ON directory_profiles(version,priority,stamp DESC,name COLLATE NOCASE,id);
-- Correct the three previous batch keys, constrained to the precisely audited associations.
UPDATE memberships SET year=2025,batch='F25',source='https://www.ycombinator.com/companies/deeptrace',checked='2026-12-25'
 WHERE domain='deeptrace.com' AND program='Y Combinator (YC)' AND year=2026 AND batch='W26';
UPDATE memberships SET batch='F25',source='https://www.ycombinator.com/companies/the-context-company',checked='2026-12-25'
 WHERE domain='thecontextcompany.com' AND program='Y Combinator (YC)' AND year=2025 AND batch='S25';
UPDATE memberships SET batch='W24',source='https://www.ycombinator.com/companies/furtherai',checked='2026-12-25'
 WHERE domain='furtherai.com' AND program='Y Combinator (YC)' AND year=2024 AND batch='S24';
CREATE INDEX directory_advice ON directory_profiles(version,stamp DESC,id)
 WHERE ai=1 AND slug IS NULL AND status='Active' AND website IS NOT NULL AND aiBasis IS NOT NULL;
