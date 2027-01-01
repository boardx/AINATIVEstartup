-- Local to this project. Zero authority until scoped activation. Older Workers ignore these tables.
CREATE TABLE IF NOT EXISTS gs_policy (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 9007199254740991),
 mode TEXT NOT NULL CHECK(mode IN ('off','observe','site')),
 expires INTEGER NOT NULL DEFAULT 0 CHECK(typeof(expires)='integer' AND expires BETWEEN 0 AND 253402300799),
 spend_cents INTEGER NOT NULL DEFAULT 0 CHECK(spend_cents=0)
);
INSERT INTO gs_policy(singleton,revision,mode) SELECT 1,1,'off' WHERE NOT EXISTS(SELECT 1 FROM gs_policy);
CREATE TRIGGER IF NOT EXISTS gs_policy_single BEFORE INSERT ON gs_policy
 WHEN EXISTS(SELECT 1 FROM gs_policy) BEGIN SELECT RAISE(ABORT,'Use revision update'); END;
CREATE TRIGGER IF NOT EXISTS gs_policy_keep BEFORE DELETE ON gs_policy
 BEGIN SELECT RAISE(ABORT,'Disable via mode'); END;
CREATE TRIGGER IF NOT EXISTS gs_policy_version BEFORE UPDATE ON gs_policy
 WHEN NEW.revision<=OLD.revision BEGIN SELECT RAISE(ABORT,'Increment policy revision'); END;
CREATE TABLE IF NOT EXISTS gs_stages (
 tick INTEGER PRIMARY KEY, revision INTEGER NOT NULL,
 core TEXT NOT NULL CHECK(core IN ('ok','failed','risk')),
 demand TEXT NOT NULL CHECK(demand IN ('ok','idle','partial','failed')),
 staff TEXT NOT NULL CHECK(staff IN ('ok','idle','failed')),
 strategy TEXT NOT NULL CHECK(strategy IN ('due','idle','applied','blocked','failed')),
 recorded INTEGER NOT NULL
);
-- The latest committed row is both decision and actuator. Never queue an external side effect.
CREATE TABLE IF NOT EXISTS gs_choices (
 tick INTEGER PRIMARY KEY, revision INTEGER NOT NULL, parent INTEGER NOT NULL,
 start_day INTEGER NOT NULL, review_at INTEGER NOT NULL CHECK(review_at>tick),
 segment TEXT NOT NULL CHECK(segment IN ('founder','operator','investor')),
 variant TEXT NOT NULL CHECK(variant IN ('problem','proof','value')),
 action TEXT NOT NULL CHECK(action IN ('stage','show','hold','stop','protect')),
 outcome TEXT NOT NULL CHECK(outcome IN ('first','insufficient','directional','negative','incident','changed','resumed')),
 reason TEXT NOT NULL, payload TEXT NOT NULL CHECK(length(payload)<=24000 AND json_valid(payload)),
 UNIQUE(revision,parent)
);
CREATE INDEX IF NOT EXISTS gs_choices_by_revision ON gs_choices(revision,tick DESC);
CREATE TABLE IF NOT EXISTS gs_daily (
 day INTEGER NOT NULL, revision INTEGER NOT NULL, tick INTEGER NOT NULL,
 choice INTEGER NOT NULL, summary TEXT NOT NULL CHECK(length(summary)<=24000 AND json_valid(summary)),
 PRIMARY KEY(day,revision)
) WITHOUT ROWID;
