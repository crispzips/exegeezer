-- Brings a database from the palimpsests schema (PR #60) to the drafts schema. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-drafts.sql
BEGIN;

-- when a text was first circulated (null = never)
ALTER TABLE text ADD COLUMN circulated_at timestamp;

ALTER TABLE text DROP CONSTRAINT text_production_status_check;
ALTER TABLE text DROP CONSTRAINT text_status_visibility_check;

-- "circulated" was a status: such a text has been circulated, and is a manuscript. So is anything else that has been
-- circulated to someone. What was called "manuscript" without that is a draft.
UPDATE text t SET circulated_at = t.updated_at
	WHERE (t.production_status = 'circulated' AND t.type <> 'commentary')
		OR EXISTS (SELECT 1 FROM text_share s WHERE s.text_id = t.id);
UPDATE text SET production_status = CASE WHEN circulated_at IS NOT NULL THEN 'manuscript' ELSE 'draft' END
	WHERE production_status IN ('manuscript', 'circulated');
-- a commentary has the status of the (unpublished) text it is on, from the texts commented on outwards
WITH RECURSIVE chain AS (
	SELECT t.id, t.production_status AS status, 0 AS depth FROM text t WHERE t.commentary_on IS NULL
	UNION ALL
	SELECT c.id,
		CASE WHEN chain.status IN ('published', 'recanted', 'burned') THEN c.production_status ELSE chain.status END,
		chain.depth + 1
	FROM chain JOIN text c ON c.commentary_on = chain.id
	WHERE chain.depth < 100
)
UPDATE text SET production_status = chain.status
	FROM chain WHERE chain.id = text.id AND chain.depth > 0 AND text.production_status NOT IN ('recanted', 'burned');

ALTER TABLE text ALTER COLUMN production_status SET DEFAULT 'draft';
ALTER TABLE text ADD CONSTRAINT text_production_status_check
	CHECK (production_status in ('draft', 'idea', 'manuscript', 'under review', 'published', 'recanted', 'burned'));
ALTER TABLE text ADD CONSTRAINT text_status_visibility_check
	CHECK (production_status not in ('published', 'recanted', 'burned') or visibility = 'public');

-- destroying an unpublished text is deleting it; only a published one is burned
UPDATE proposal p SET action = 'delete' FROM text t
	WHERE t.id = p.text_id AND p.action = 'burn' AND t.production_status NOT IN ('published', 'recanted', 'burned');

-- tags in use stay when the account that added them is deleted
ALTER TABLE text_tag ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE text_tag DROP CONSTRAINT text_tag_user_id_user_id_fk;
ALTER TABLE text_tag ADD CONSTRAINT text_tag_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE set null;
ALTER TABLE persona_tag ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE persona_tag DROP CONSTRAINT persona_tag_user_id_user_id_fk;
ALTER TABLE persona_tag ADD CONSTRAINT persona_tag_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE set null;

-- a tag we imported is kept for good, whatever becomes of the set it came in
ALTER TABLE tag ADD COLUMN imported boolean NOT NULL DEFAULT false;
UPDATE tag SET imported = true WHERE id IN (SELECT m.tag_id FROM tag_set_tag m JOIN tag_set s ON s.id = m.tag_set_id AND s.kind = 'global');

-- a tag a user made is deleted as soon as it is attached to nothing (checked as each transaction ends)
CREATE FUNCTION delete_unused_tag() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	-- locked first, so that a use being added at the same moment is seen
	PERFORM 1 FROM tag WHERE id = OLD.tag_id FOR UPDATE;
	DELETE FROM tag t WHERE t.id = OLD.tag_id AND NOT t.imported
		AND NOT EXISTS (SELECT 1 FROM text_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM persona_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM tag_set_tag WHERE tag_id = t.id);
	RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER text_tag_unused AFTER DELETE ON text_tag
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delete_unused_tag();
CREATE CONSTRAINT TRIGGER persona_tag_unused AFTER DELETE ON persona_tag
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delete_unused_tag();
-- (and any already unused go now)
DELETE FROM tag t WHERE NOT t.imported AND NOT EXISTS (SELECT 1 FROM text_tag WHERE tag_id = t.id)
	AND NOT EXISTS (SELECT 1 FROM persona_tag WHERE tag_id = t.id)
	AND NOT EXISTS (SELECT 1 FROM tag_set_tag WHERE tag_id = t.id);

COMMIT;
