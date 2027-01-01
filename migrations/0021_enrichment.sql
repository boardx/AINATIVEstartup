-- Additive, isolated from editorial records, payments and identities.
CREATE TABLE IF NOT EXISTS enrich_state(
 revision TEXT NOT NULL, feed TEXT NOT NULL, token TEXT, lease INTEGER NOT NULL DEFAULT 0,
 due INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, checked INTEGER,
 active TEXT, previous TEXT, attempted INTEGER, issue TEXT, stats TEXT,
 PRIMARY KEY(revision,feed)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS enrich_blocks(
 revision TEXT NOT NULL, feed TEXT NOT NULL, token TEXT NOT NULL, bucket INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)), created INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(revision,feed,token,bucket)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS enrich_history(
 revision TEXT NOT NULL, feed TEXT NOT NULL, day TEXT NOT NULL, checked INTEGER NOT NULL,
 stats TEXT NOT NULL, PRIMARY KEY(revision,feed,day)
) WITHOUT ROWID;
