-- Authority personae get links to authority files: Wikidata, VIAF and ORCID.
-- Safe to run more than once.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-authority-links.sql
BEGIN;

ALTER TABLE persona ADD COLUMN IF NOT EXISTS wikidata_id text;
ALTER TABLE persona ADD COLUMN IF NOT EXISTS viaf_id text;
ALTER TABLE persona ADD COLUMN IF NOT EXISTS orc_id text;
CREATE INDEX IF NOT EXISTS persona_wikidata_id_idx ON persona (wikidata_id) WHERE wikidata_id IS NOT NULL;

COMMIT;
