-- "pre-import" is a new status: a text found in an outside library and previewed, not yet claimed.
-- Safe to run more than once.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-pre-import.sql
BEGIN;

ALTER TABLE text DROP CONSTRAINT IF EXISTS text_production_status_check;
ALTER TABLE text ADD CONSTRAINT text_production_status_check
	CHECK (production_status in ('draft', 'scribble', 'manuscript', 'under review', 'published', 'recanted', 'burned', 'sealed', 'pre-import'));

COMMIT;
