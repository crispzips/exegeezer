-- Saving only what changed: each text gets a version, and remembers the save that made it. Safe to run more than once.
--   psql "$DATABASE_URL" -f scripts/migrate-versions.sql
ALTER TABLE text ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 0;
ALTER TABLE text ADD COLUMN IF NOT EXISTS last_save uuid;
