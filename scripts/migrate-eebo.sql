-- Adds the catalogue of early English books (EEBO-TCP): one row for each book of the Partnership's index. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-eebo.sql
-- Then fill it with scripts/eebo-catalogue.mjs. It only adds a table (and the pg_trgm extension, which comes with
-- Postgres), so code from before it goes on working.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE eebo_text (
	id text PRIMARY KEY,
	eebo text NOT NULL DEFAULT '',
	stc text NOT NULL DEFAULT '',
	author text NOT NULL DEFAULT '',
	date text NOT NULL DEFAULT '',
	title text NOT NULL,
	terms text NOT NULL DEFAULT '',
	pages integer NOT NULL DEFAULT 0,
	haystack text NOT NULL
);
CREATE INDEX "eebo_text_haystack_idx" ON eebo_text USING gin (haystack gin_trgm_ops);

COMMIT;
