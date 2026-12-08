-- Adds locked beads: a lock on each bead, the beads a locked bead needs visited, and each user's visits.
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-locks.sql
-- It only adds, and every bead starts open, so code from before it goes on working.
BEGIN;

ALTER TABLE bead ADD COLUMN lock text NOT NULL DEFAULT 'open';
ALTER TABLE bead ADD CONSTRAINT bead_lock_check CHECK (lock in ('open', 'visible', 'hidden'));

CREATE TABLE bead_prerequisite (
	bead_id uuid NOT NULL CONSTRAINT bead_prerequisite_bead_id_bead_id_fk REFERENCES bead(id) ON DELETE cascade,
	requires_bead_id uuid NOT NULL CONSTRAINT bead_prerequisite_requires_bead_id_bead_id_fk REFERENCES bead(id) ON DELETE cascade,
	CONSTRAINT bead_prerequisite_bead_id_requires_bead_id_pk PRIMARY KEY (bead_id, requires_bead_id),
	CONSTRAINT bead_prerequisite_self_check CHECK (bead_id <> requires_bead_id)
);
CREATE INDEX "bead_prerequisite_requires_idx" ON bead_prerequisite (requires_bead_id);

CREATE TABLE bead_visit (
	user_id text NOT NULL CONSTRAINT bead_visit_user_id_user_id_fk REFERENCES "user"(id) ON DELETE cascade,
	bead_id uuid NOT NULL CONSTRAINT bead_visit_bead_id_bead_id_fk REFERENCES bead(id) ON DELETE cascade,
	visited_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT bead_visit_user_id_bead_id_pk PRIMARY KEY (user_id, bead_id)
);
CREATE INDEX "bead_visit_beadId_idx" ON bead_visit (bead_id);

COMMIT;
