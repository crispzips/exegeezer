-- A distillate is published on its own, no longer because what it distills is. Distillates already fixed by the old
-- rule (their paragraph or section in a published, recanted or burned text) count as published from when they were
-- written. (Those of a sealed text are sealed with it, and published at its time.) Safe to run more than once.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-distillate-publication.sql
BEGIN;

ALTER TABLE distillate ADD COLUMN IF NOT EXISTS published_at timestamp;
UPDATE distillate d SET published_at = d.created_at
	WHERE d.published_at IS NULL AND EXISTS (
		SELECT 1 FROM text_item i JOIN text t ON t.id = i.text_id AND t.type <> 'commentary'
			AND ((t.visibility = 'public' AND t.production_status = 'published') OR t.production_status IN ('recanted', 'burned'))
		WHERE i.paragraph_id = d.paragraph_id OR i.section_id = d.section_id);

-- (an earlier draft of this change kept a sealed text's choice of distillates; sealing now takes them all)
ALTER TABLE text DROP COLUMN IF EXISTS distillates_on_publish;

COMMIT;
