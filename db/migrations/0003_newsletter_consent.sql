CREATE TABLE newsletter_confirmations (
  email TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  lang TEXT NOT NULL DEFAULT 'en',
  expires_at INTEGER NOT NULL,
  requested_at INTEGER NOT NULL
);
