-- Adds an essence and tags to sections. A section's essence (a few words on what it is for) lives on the section, like a
-- paragraph's description; its tags are in section_tag, counted like any other tags (personal sets, and keeping a tag from
-- being deleted while it is on something).
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-section-tags.sql
-- It only adds, so code from before it goes on working.
BEGIN;

ALTER TABLE section ADD COLUMN essence text;

CREATE TABLE section_tag (
	section_id uuid NOT NULL CONSTRAINT section_tag_section_id_section_id_fk REFERENCES section(id) ON DELETE cascade,
	tag_id uuid NOT NULL CONSTRAINT section_tag_tag_id_tag_id_fk REFERENCES tag(id) ON DELETE cascade,
	user_id text CONSTRAINT section_tag_user_id_user_id_fk REFERENCES "user"(id) ON DELETE set null,
	created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX section_tag_idx ON section_tag (section_id, tag_id, user_id);
CREATE INDEX "section_tag_tagId_idx" ON section_tag (tag_id);
CREATE INDEX "section_tag_userId_idx" ON section_tag (user_id);

CREATE OR REPLACE VIEW tag_set_member AS
	select tag_set_id, tag_id from tag_set_tag
	union
	select s.id as tag_set_id, applied.tag_id from tag_set s
		join (select user_id, tag_id from text_tag union select user_id, tag_id from persona_tag union select user_id, tag_id from linkage_tag union select user_id, tag_id from section_tag) applied
			on applied.user_id = s.owner_id;

CREATE OR REPLACE FUNCTION delete_unused_tag() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	-- locked first, so that a use being added at the same moment is seen
	PERFORM 1 FROM tag WHERE id = OLD.tag_id FOR UPDATE;
	DELETE FROM tag t WHERE t.id = OLD.tag_id AND NOT t.imported
		AND NOT EXISTS (SELECT 1 FROM text_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM persona_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM linkage_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM section_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM tag_set_tag WHERE tag_id = t.id);
	RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER section_tag_unused AFTER DELETE ON section_tag
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delete_unused_tag();

COMMIT;
