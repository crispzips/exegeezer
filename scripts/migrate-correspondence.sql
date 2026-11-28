-- Adds correspondence between users. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-correspondence.sql
BEGIN;

CREATE TABLE correspondence (
	requester_id text NOT NULL,
	recipient_id text NOT NULL,
	created_at timestamp DEFAULT now() NOT NULL,
	accepted_at timestamp,
	CONSTRAINT correspondence_requester_id_recipient_id_pk PRIMARY KEY (requester_id, recipient_id),
	CONSTRAINT correspondence_not_self_check CHECK (requester_id <> recipient_id),
	CONSTRAINT correspondence_requester_id_user_id_fk FOREIGN KEY (requester_id) REFERENCES "user" (id) ON DELETE CASCADE,
	CONSTRAINT correspondence_recipient_id_user_id_fk FOREIGN KEY (recipient_id) REFERENCES "user" (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX correspondence_pair_idx ON correspondence (least(requester_id, recipient_id), greatest(requester_id, recipient_id));
CREATE INDEX "correspondence_recipientId_idx" ON correspondence (recipient_id);

COMMIT;
