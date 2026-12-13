-- Live Civic Tools & CSO directory overrides/additions/deletions (layered over static directory.generated.json)
CREATE TABLE IF NOT EXISTS directory_entries (
  slug TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'beta',
  sectors_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  maintainers_json TEXT NOT NULL DEFAULT '[]',
  website TEXT NOT NULL DEFAULT '',
  repo_url TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  date_added TEXT NOT NULL DEFAULT '',
  last_updated TEXT NOT NULL DEFAULT '',
  is_deleted INTEGER NOT NULL DEFAULT 0,
  updated_by_id TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Public/community submissions & change requests awaiting admin approval
CREATE TABLE IF NOT EXISTS directory_submissions (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  target_slug TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'project',
  payload_json TEXT NOT NULL,
  change_note TEXT NOT NULL DEFAULT '',
  submitter_id TEXT NOT NULL DEFAULT '',
  submitter_name TEXT NOT NULL DEFAULT '',
  submitter_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT NOT NULL DEFAULT '',
  review_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_directory_submissions_status
  ON directory_submissions (status, created_at DESC);
