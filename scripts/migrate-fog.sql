-- Adds foggy visibility: a fog setting on each text ('none', 'fog' or 'heavy') and the beads a beadwork starts from.
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-fog.sql
-- It only adds, and every text starts with no fog, so code from before it goes on working.
BEGIN;

ALTER TABLE text ADD COLUMN fog text NOT NULL DEFAULT 'none';
ALTER TABLE text ADD CONSTRAINT text_fog_check CHECK (fog in ('none', 'fog', 'heavy'));
ALTER TABLE bead ADD COLUMN initial boolean NOT NULL DEFAULT false;

COMMIT;
