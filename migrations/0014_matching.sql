-- Exact public lookup keys. Keep paths and subdomains distinct, stripping only
-- a leading www. D1 stores no submitted lists, upload tokens or customer notes.
ALTER TABLE directory_profiles ADD COLUMN website_host TEXT
 GENERATED ALWAYS AS (
   CASE WHEN website LIKE 'https://%' THEN
     lower(substr(website,CASE WHEN website LIKE 'https://www.%' THEN 13 ELSE 9 END,
       instr(substr(website,CASE WHEN website LIKE 'https://www.%' THEN 13 ELSE 9 END)||'/','/')-1))
   END
 ) VIRTUAL;
CREATE INDEX directory_hostname ON directory_profiles(version,website_host) WHERE website_host IS NOT NULL;
CREATE INDEX directory_exact_name ON directory_profiles(version,lower(name));
