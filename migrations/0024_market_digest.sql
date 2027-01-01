-- One small public comparison per confirmed source generation, never per user.
CREATE TABLE IF NOT EXISTS market_digest (
  revision TEXT NOT NULL, feed TEXT NOT NULL, checked INTEGER NOT NULL,
  previous_checked INTEGER, compared INTEGER, total INTEGER,
  changes TEXT NOT NULL CHECK(json_valid(changes) AND json_type(changes)='array'
    AND json_array_length(changes)<=20 AND length(changes)<65536),
  PRIMARY KEY(revision,feed,checked),
  CHECK(previous_checked IS NULL OR previous_checked<checked),
  CHECK((compared IS NULL AND total IS NULL AND changes='[]') OR
        (previous_checked IS NOT NULL AND compared>0 AND total>=json_array_length(changes)))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS market_digest_retention ON market_digest(checked);
