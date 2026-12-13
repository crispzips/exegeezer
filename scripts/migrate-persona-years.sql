-- Personae get year ranges (lived, flourished, reigned), and authority personae stop being unique by name: two authors can
-- share a name and even years, so an authority persona is found by its name together with its ranges.
-- Safe to run more than once.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-persona-years.sql
BEGIN;

ALTER TABLE persona ADD COLUMN IF NOT EXISTS year_ranges jsonb NOT NULL DEFAULT '[]'::jsonb;
DROP INDEX IF EXISTS persona_authority_name_idx;
CREATE INDEX IF NOT EXISTS persona_authority_name_idx ON persona (name) WHERE authority;

COMMIT;
