-- Only daily totals. Existing match-runs records may predate row measurement.
ALTER TABLE acquisition_daily ADD COLUMN exact_rows INTEGER NOT NULL DEFAULT 0;
ALTER TABLE acquisition_daily ADD COLUMN ambiguous_rows INTEGER NOT NULL DEFAULT 0;
ALTER TABLE acquisition_daily ADD COLUMN missing_rows INTEGER NOT NULL DEFAULT 0;
ALTER TABLE acquisition_daily ADD COLUMN invalid_rows INTEGER NOT NULL DEFAULT 0;
ALTER TABLE acquisition_daily ADD COLUMN duplicate_rows INTEGER NOT NULL DEFAULT 0;
