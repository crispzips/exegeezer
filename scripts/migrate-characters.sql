-- Adds the default persona (a property each user gives one of their personae, "self" to begin with) and characters: made by users, belonging to personae (many to many, across users), appearing in texts, with tags
-- (counted like any other tags: personal sets, and keeping a tag from being deleted while it is on something).
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-characters.sql
-- It only adds, so code from before it goes on working.
BEGIN;

-- the default persona: each user's is their "self" until they pick another of their personae
ALTER TABLE user_persona ADD COLUMN is_default boolean NOT NULL DEFAULT false;
UPDATE user_persona SET is_default = true WHERE is_self;
CREATE UNIQUE INDEX user_persona_one_default_idx ON user_persona (user_id) WHERE is_default;

CREATE TABLE character (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	name text NOT NULL,
	story text,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE persona_character (
	persona_id uuid NOT NULL CONSTRAINT persona_character_persona_id_persona_id_fk REFERENCES persona(id) ON DELETE cascade,
	character_id uuid NOT NULL CONSTRAINT persona_character_character_id_character_id_fk REFERENCES character(id) ON DELETE cascade,
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT persona_character_persona_id_character_id_pk PRIMARY KEY (persona_id, character_id)
);
CREATE INDEX "persona_character_characterId_idx" ON persona_character (character_id);

CREATE TABLE character_text (
	character_id uuid NOT NULL CONSTRAINT character_text_character_id_character_id_fk REFERENCES character(id) ON DELETE cascade,
	text_id uuid NOT NULL CONSTRAINT character_text_text_id_text_id_fk REFERENCES text(id) ON DELETE cascade,
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT character_text_character_id_text_id_pk PRIMARY KEY (character_id, text_id)
);
CREATE INDEX "character_text_textId_idx" ON character_text (text_id);

CREATE TABLE character_tag (
	character_id uuid NOT NULL CONSTRAINT character_tag_character_id_character_id_fk REFERENCES character(id) ON DELETE cascade,
	tag_id uuid NOT NULL CONSTRAINT character_tag_tag_id_tag_id_fk REFERENCES tag(id) ON DELETE cascade,
	user_id text CONSTRAINT character_tag_user_id_user_id_fk REFERENCES "user"(id) ON DELETE set null,
	created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX character_tag_idx ON character_tag (character_id, tag_id, user_id);
CREATE INDEX "character_tag_tagId_idx" ON character_tag (tag_id);
CREATE INDEX "character_tag_userId_idx" ON character_tag (user_id);

CREATE OR REPLACE VIEW tag_set_member AS
	select tag_set_id, tag_id from tag_set_tag
	union
	select s.id as tag_set_id, applied.tag_id from tag_set s
		join (select user_id, tag_id from text_tag union select user_id, tag_id from persona_tag union select user_id, tag_id from linkage_tag union select user_id, tag_id from section_tag union select user_id, tag_id from character_tag) applied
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
		AND NOT EXISTS (SELECT 1 FROM character_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM tag_set_tag WHERE tag_id = t.id);
	RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER character_tag_unused AFTER DELETE ON character_tag
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delete_unused_tag();

COMMIT;
