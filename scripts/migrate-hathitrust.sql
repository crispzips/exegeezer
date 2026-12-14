-- Adds the HathiTrust catalogue: one row for each public-domain volume of the Hathifiles. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-hathitrust.sql
-- Then fill it with scripts/hathitrust-catalogue.mjs. It only adds a table (and the pg_trgm extension, which comes with
-- Postgres), so code from before it goes on working.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE hathi_volume (
	htid text PRIMARY KEY,
	title text NOT NULL,
	author text NOT NULL DEFAULT '',
	year integer,
	lang text NOT NULL DEFAULT '',
	volume text NOT NULL DEFAULT '',
	bib_key text NOT NULL DEFAULT '',
	haystack text NOT NULL
);
CREATE INDEX "hathi_volume_haystack_idx" ON hathi_volume USING gin (haystack gin_trgm_ops);
CREATE INDEX "hathi_volume_lang_idx" ON hathi_volume (lang);

COMMIT;
