-- Preserved with the private request only. Waiting jobs must keep the exact
-- approved evidence through catalogue refreshes. Deleting the request removes it.
ALTER TABLE agent_briefs ADD COLUMN selection_snapshot TEXT
  CHECK(selection_snapshot IS NULL OR (length(selection_snapshot)<=5600 AND json_valid(selection_snapshot)));
