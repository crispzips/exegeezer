-- The status "idea" becomes "scribble", and "sealed" is a new status, whose texts hold the time they are to be
-- published. Safe to run more than once.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-statuses.sql
BEGIN;

ALTER TABLE text DROP CONSTRAINT IF EXISTS text_production_status_check;
UPDATE text SET production_status = 'scribble' WHERE production_status = 'idea';
ALTER TABLE text ADD CONSTRAINT text_production_status_check
	CHECK (production_status in ('draft', 'scribble', 'manuscript', 'under review', 'published', 'recanted', 'burned', 'sealed'));
-- changes of status still waiting for an answer
UPDATE proposal SET payload = jsonb_set(payload, '{productionStatus}', '"scribble"') WHERE payload->>'productionStatus' = 'idea';

-- when a sealed text is to be published (a commentary on one is sealed along with it, and has no time of its own)
ALTER TABLE text ADD COLUMN IF NOT EXISTS publish_at timestamp;
ALTER TABLE text DROP CONSTRAINT IF EXISTS text_publish_at_check;
ALTER TABLE text ADD CONSTRAINT text_publish_at_check
	CHECK ((publish_at IS NOT NULL) = (production_status = 'sealed' AND type <> 'commentary'));
CREATE INDEX IF NOT EXISTS "text_publishAt_idx" ON text (publish_at) WHERE publish_at IS NOT NULL;

COMMIT;
