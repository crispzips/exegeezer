-- Adds the texts a user has marked as read. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-reads.sql
BEGIN;

CREATE TABLE text_read (
	user_id text NOT NULL,
	text_id uuid NOT NULL,
	read_at timestamp DEFAULT now() NOT NULL,
	CONSTRAINT text_read_user_id_text_id_pk PRIMARY KEY (user_id, text_id),
	CONSTRAINT text_read_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE,
	CONSTRAINT text_read_text_id_text_id_fk FOREIGN KEY (text_id) REFERENCES text (id) ON DELETE CASCADE
);
CREATE INDEX "text_read_textId_idx" ON text_read (text_id);

COMMIT;
