-- Adds section types: a section's type (abstract, bibliography, argumentative...) on its place in a text.
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-section-types.sql
-- It only adds, and every section starts untyped, so code from before it goes on working.
BEGIN;

ALTER TABLE text_item ADD COLUMN section_type text;

COMMIT;
