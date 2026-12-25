-- Private data. User handles are random, stable IDs, never payment emails.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT COLLATE NOCASE NOT NULL UNIQUE,
  created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE account_passkeys (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL CHECK(counter >= 0),
  created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX account_passkeys_owner ON account_passkeys(account_id);
CREATE TABLE account_sessions (
  browser_hash TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created INTEGER NOT NULL DEFAULT (unixepoch()),
  expires INTEGER NOT NULL
);
CREATE INDEX account_sessions_expiry ON account_sessions(expires);
CREATE INDEX account_sessions_owner ON account_sessions(account_id);
CREATE TABLE auth_challenges (
  browser_hash TEXT PRIMARY KEY NOT NULL,
  challenge TEXT NOT NULL,
  origin TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('login','register','add')),
  account_id TEXT,
  username TEXT,
  expires INTEGER NOT NULL
);
CREATE INDEX auth_challenges_expiry ON auth_challenges(expires);
