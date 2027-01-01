-- A voluntary comparison of an existing three-company brief. Never log a
-- question, vendor, source, price, IP, raw file or payment in this table.
CREATE TABLE brief_rechecks (
  brief_id TEXT NOT NULL REFERENCES agent_briefs(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  checked INTEGER NOT NULL CHECK(checked>0 AND date(checked,'unixepoch') IS NOT NULL AND day=date(checked,'unixepoch')),
  state TEXT NOT NULL CHECK(state IN ('same','changed','unavailable','replaced')),
  PRIMARY KEY(brief_id,day)
) WITHOUT ROWID;
CREATE INDEX brief_rechecks_day ON brief_rechecks(day,state);
