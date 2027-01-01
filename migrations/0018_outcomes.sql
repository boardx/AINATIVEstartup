-- Optional owner feedback is erased with its brief, including the 30-day expiry.
-- Never upload spreadsheets, free text or operational measurements here.
ALTER TABLE agent_briefs ADD COLUMN outcome TEXT
  CHECK(outcome IS NULL OR (length(outcome)<=320 AND json_valid(outcome) AND json_type(outcome)='object'));
