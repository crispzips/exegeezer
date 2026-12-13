-- English versions of imported titles and of authority personae's names, beside the originals, with where each came from
-- ('provided' | 'wikidata' | 'translation' | 'romanization'). Safe to run more than once.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-english.sql
BEGIN;

ALTER TABLE "text" ADD COLUMN IF NOT EXISTS title_english text;
ALTER TABLE "text" ADD COLUMN IF NOT EXISTS title_english_from text;
ALTER TABLE persona ADD COLUMN IF NOT EXISTS name_english text;
ALTER TABLE persona ADD COLUMN IF NOT EXISTS name_english_from text;

COMMIT;
