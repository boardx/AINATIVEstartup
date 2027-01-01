-- Optional private task queue. No enrolment on registration, profile save or payment.
-- A single account row holds the latest seven local research cards. Changing
-- any profile revision revokes the prior policy and destroys the old cards.
CREATE TABLE IF NOT EXISTS market_agents (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES market_profiles(account_id) ON DELETE CASCADE,
  revision TEXT NOT NULL CHECK(length(revision)=36),
  profile_revision TEXT CHECK(profile_revision IS NULL OR length(profile_revision)=36),
  watch TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(watch) AND json_type(watch)='array'
    AND json_array_length(watch)<=3 AND length(watch)<512),
  last_day INTEGER NOT NULL DEFAULT -1,
  next_try INTEGER NOT NULL DEFAULT 0,
  history TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(history) AND json_type(history)='array'
    AND json_array_length(history)<=7 AND length(history)<32768),
  CHECK(profile_revision IS NOT NULL OR (history='[]' AND watch='[]'))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS market_agent_due ON market_agents(next_try,last_day,account_id)
  WHERE profile_revision IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS market_profile_revokes_agent AFTER UPDATE ON market_profiles
 WHEN NEW.revision<>OLD.revision OR NEW.profile IS NOT OLD.profile
 BEGIN
   DELETE FROM market_agents WHERE account_id=OLD.account_id;
 END;
