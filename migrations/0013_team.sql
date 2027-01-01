-- No event-level tracking. Measurements start on deployment, with no historical guesses.
ALTER TABLE acquisition_daily ADD COLUMN measured INTEGER NOT NULL DEFAULT 0;
ALTER TABLE acquisition_daily ADD COLUMN insufficient INTEGER NOT NULL DEFAULT 0;
ALTER TABLE acquisition_daily ADD COLUMN intent INTEGER NOT NULL DEFAULT 0;
CREATE TABLE staff_reviews(
  day TEXT NOT NULL DEFAULT CURRENT_DATE,
  role TEXT NOT NULL CHECK(role IN ('strategy','brand','architecture','ux','marketing','sales','research','success','revenue','reliability')),
  priority INTEGER NOT NULL CHECK(priority BETWEEN 0 AND 2),
  action TEXT NOT NULL,
  evidence TEXT NOT NULL CHECK(json_valid(evidence) AND json_type(evidence)='object'),
  policy INTEGER NOT NULL,
  created INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(day,role)
) WITHOUT ROWID;
