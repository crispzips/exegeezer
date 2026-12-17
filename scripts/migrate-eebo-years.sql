-- Adds the years each early book's date covers to the catalogue (eebo_text), so a search can be narrowed to a period. Run once:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-eebo-years.sql
-- Then re-run scripts/eebo-catalogue.mjs to fill them. It only adds columns, so code from before it goes on working.
BEGIN;

ALTER TABLE eebo_text ADD COLUMN IF NOT EXISTS year_from integer;
ALTER TABLE eebo_text ADD COLUMN IF NOT EXISTS year_to integer;
CREATE INDEX IF NOT EXISTS "eebo_text_years_idx" ON eebo_text (year_from, year_to);

COMMIT;
