-- One opt-in, public business description per account. A deletion clears the
-- payload but keeps a new revision, so a stale client cannot recreate it.
CREATE TABLE IF NOT EXISTS market_profiles (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  revision TEXT NOT NULL CHECK(length(revision) = 36),
  profile TEXT CHECK(profile IS NULL OR
    (length(profile) <= 8192 AND json_valid(profile) AND json_type(profile) = 'object')),
  updated INTEGER NOT NULL DEFAULT (unixepoch())
) WITHOUT ROWID;
