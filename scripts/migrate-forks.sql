-- Adds forking history. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-forks.sql
-- Copies made before this have no record of what they were copied from.
BEGIN;

CREATE TABLE text_fork (
	text_id uuid PRIMARY KEY NOT NULL,
	forked_from uuid NOT NULL,
	forked_at timestamp DEFAULT now() NOT NULL,
	CONSTRAINT text_fork_not_self_check CHECK (text_id <> forked_from)
);
CREATE INDEX "text_fork_forkedFrom_idx" ON text_fork (forked_from);

COMMIT;
