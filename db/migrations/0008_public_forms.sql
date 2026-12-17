-- Schema for the public /volunteer and /contact forms (PRs #55 and #60).
--
-- volunteer_applications: the API also creates this table if missing, so this migration is safe
-- to apply after the code is already live.
--
-- contact_messages.status and contact_messages.updated_at are not added here. SQLite has no
-- ADD COLUMN IF NOT EXISTS, and production already gained both columns at runtime, so an ALTER
-- here would fail there. functions/_lib/contactTable.ts adds them when missing.
CREATE TABLE IF NOT EXISTS volunteer_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  roles TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  background TEXT NOT NULL,
  availability TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- The repeat-signup check and the daily notification-email cap both filter on these.
CREATE INDEX IF NOT EXISTS idx_volunteer_applications_email_created
  ON volunteer_applications (email, created_at);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created
  ON contact_messages (created_at);
