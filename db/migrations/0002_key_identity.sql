ALTER TABLE api_keys ADD COLUMN clerk_issuer TEXT NOT NULL DEFAULT '';
-- Keys predating instance binding must be reissued to verified current staff.
UPDATE api_keys SET revoked_at = COALESCE(revoked_at, datetime('now')) WHERE clerk_issuer = '';
