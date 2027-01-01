-- A release URL can change on amendment. Legacy URLs and HN questions have
-- no process key. SQLite permits multiple NULLs in this unique index.
ALTER TABLE demand_signals ADD COLUMN procurement_id TEXT;
CREATE UNIQUE INDEX demand_process ON demand_signals(procurement_id) WHERE procurement_id IS NOT NULL;
