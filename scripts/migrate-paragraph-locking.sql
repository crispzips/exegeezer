-- Adds paragraph locking: who each paragraph is assigned to (as author or editor), and who locked it.
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-paragraph-locking.sql
-- Every existing paragraph is assigned, as author, to the authors of the texts that hold it, and starts unlocked, so
-- code from before it goes on working.
BEGIN;

ALTER TABLE paragraph ADD COLUMN locked_by uuid CONSTRAINT paragraph_locked_by_persona_id_fk REFERENCES persona(id) ON DELETE set null;
ALTER TABLE paragraph ADD COLUMN locked_at timestamp;

CREATE TABLE paragraph_assignment (
	paragraph_id uuid NOT NULL CONSTRAINT paragraph_assignment_paragraph_id_paragraph_id_fk REFERENCES paragraph(id) ON DELETE cascade,
	persona_id uuid NOT NULL CONSTRAINT paragraph_assignment_persona_id_persona_id_fk REFERENCES persona(id) ON DELETE cascade,
	role text NOT NULL,
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT paragraph_assignment_paragraph_id_persona_id_pk PRIMARY KEY (paragraph_id, persona_id),
	CONSTRAINT paragraph_assignment_role_check CHECK (role in ('author', 'editor'))
);
CREATE INDEX "paragraph_assignment_personaId_idx" ON paragraph_assignment (persona_id);

INSERT INTO paragraph_assignment (paragraph_id, persona_id, role)
SELECT DISTINCT i.paragraph_id, a.persona_id, 'author'
FROM text_item i JOIN text_author a ON a.text_id = i.text_id
WHERE i.paragraph_id IS NOT NULL;

COMMIT;
