-- Authority personae: real authors (Plato, John Grisham) that belong to The Exegeezer, not to any user.
-- Safe to run more than once.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-authority.sql
BEGIN;

ALTER TABLE persona ADD COLUMN IF NOT EXISTS authority boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS persona_authority_name_idx ON persona (name) WHERE authority;

COMMIT;
