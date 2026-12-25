-- Adds original credits: the people who edited, translated, illustrated or otherwise worked on a text before it came here, credited as personae.
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-original-credits.sql
-- It only adds, so code from before it goes on working.
BEGIN;

CREATE TABLE text_credit (
	text_id uuid NOT NULL CONSTRAINT text_credit_text_id_text_id_fk REFERENCES text(id) ON DELETE cascade,
	persona_id uuid NOT NULL CONSTRAINT text_credit_persona_id_persona_id_fk REFERENCES persona(id) ON DELETE cascade,
	role text NOT NULL,
	position integer NOT NULL,
	CONSTRAINT text_credit_text_id_persona_id_role_pk PRIMARY KEY (text_id, persona_id, role),
	CONSTRAINT text_credit_role_check CHECK (role in ('original_editor', 'original_compiler', 'original_translator', 'original_illustrator', 'original_introduction_writer', 'original_commentator', 'original_annotator'))
);
CREATE INDEX "text_credit_personaId_idx" ON text_credit (persona_id);

COMMIT;
