-- Adds the Zenodo catalogue: one row for each openly accessible Zenodo record that has a file to read, and a table of the slices
-- of time the loader has finished. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-zenodo.sql
-- Then fill it with scripts/zenodo-catalogue.mjs. It only adds tables (and the pg_trgm extension, which comes with Postgres),
-- so code from before it goes on working.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE zenodo_record (
	recid bigint PRIMARY KEY,
	file_key text NOT NULL,
	kind text NOT NULL,
	size integer NOT NULL,
	title text NOT NULL,
	author text NOT NULL DEFAULT '',
	year integer,
	lang text NOT NULL DEFAULT '',
	license text NOT NULL DEFAULT '',
	rtype text NOT NULL DEFAULT '',
	haystack text NOT NULL
);
CREATE INDEX "zenodo_record_haystack_idx" ON zenodo_record USING gin (haystack gin_trgm_ops);
CREATE INDEX "zenodo_record_lang_idx" ON zenodo_record (lang);

CREATE TABLE zenodo_crawl (
	slice text PRIMARY KEY,
	records integer NOT NULL,
	done_at timestamp NOT NULL DEFAULT now()
);

COMMIT;
