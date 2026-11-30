-- Adds non-linear texts (beadwork), publication dates, and recanting and burning texts held as beads. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-beading.sql
-- It only adds things and loosens one rule, so code from before it goes on working.
BEGIN;

ALTER TABLE text ADD COLUMN tessellation text;
ALTER TABLE text ADD CONSTRAINT text_tessellation_check
	CHECK (tessellation is null or (tessellation in ('triadic', 'tetradic', 'hexadic') and type <> 'commentary'));
-- (texts published before now have no date: none was kept)
ALTER TABLE text ADD COLUMN published_at timestamp;

-- a text held as a bead can be recanted or burned whether or not it was ever published, so only publishing needs the
-- text to be public; what it was before is kept (null = published, as every repressed text was until now)
ALTER TABLE text ADD COLUMN repressed_from text;
-- the authors' names as they were when it was recanted or burned, which outlive the accounts behind them
ALTER TABLE text ADD COLUMN repressed_authors jsonb;
ALTER TABLE text DROP CONSTRAINT text_status_visibility_check;
ALTER TABLE text ADD CONSTRAINT text_status_visibility_check
	CHECK (production_status <> 'published' or visibility = 'public');

-- a text's tessellation, or its having none, is fixed when it is made
CREATE FUNCTION keep_tessellation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'A text keeps the tessellation it was made with';
END $$;
CREATE TRIGGER text_tessellation_kept BEFORE UPDATE OF tessellation ON text
	FOR EACH ROW WHEN (OLD.tessellation IS DISTINCT FROM NEW.tessellation) EXECUTE FUNCTION keep_tessellation();

CREATE TABLE bead (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	text_id uuid NOT NULL CONSTRAINT bead_text_id_text_id_fk REFERENCES text(id) ON DELETE cascade,
	q integer NOT NULL,
	r integer NOT NULL,
	paragraph_id uuid CONSTRAINT bead_paragraph_id_paragraph_id_fk REFERENCES paragraph(id) ON DELETE cascade,
	bubbled_text_id uuid CONSTRAINT bead_bubbled_text_id_text_id_fk REFERENCES text(id),
	CONSTRAINT bead_kind_check CHECK ((paragraph_id is null) <> (bubbled_text_id is null)),
	CONSTRAINT bead_not_self_check CHECK (bubbled_text_id is distinct from text_id)
);
CREATE UNIQUE INDEX bead_place_idx ON bead (text_id, q, r);
CREATE UNIQUE INDEX bead_paragraph_idx ON bead (text_id, paragraph_id);
CREATE INDEX "bead_paragraphId_idx" ON bead (paragraph_id);
CREATE INDEX "bead_bubbledTextId_idx" ON bead (bubbled_text_id);

CREATE TABLE linkage (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	text_id uuid NOT NULL CONSTRAINT linkage_text_id_text_id_fk REFERENCES text(id) ON DELETE cascade,
	bead_a uuid NOT NULL CONSTRAINT linkage_bead_a_bead_id_fk REFERENCES bead(id) ON DELETE cascade,
	bead_b uuid NOT NULL CONSTRAINT linkage_bead_b_bead_id_fk REFERENCES bead(id) ON DELETE cascade,
	title text,
	description text,
	direction text NOT NULL DEFAULT 'none',
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT linkage_order_check CHECK (bead_a < bead_b),
	CONSTRAINT linkage_direction_check CHECK (direction in ('none', 'ab', 'ba', 'both'))
);
CREATE UNIQUE INDEX linkage_pair_idx ON linkage (bead_a, bead_b);
CREATE INDEX "linkage_textId_idx" ON linkage (text_id);
CREATE INDEX "linkage_beadB_idx" ON linkage (bead_b);

CREATE TABLE linkage_tag (
	linkage_id uuid NOT NULL CONSTRAINT linkage_tag_linkage_id_linkage_id_fk REFERENCES linkage(id) ON DELETE cascade,
	tag_id uuid NOT NULL CONSTRAINT linkage_tag_tag_id_tag_id_fk REFERENCES tag(id) ON DELETE cascade,
	user_id text CONSTRAINT linkage_tag_user_id_user_id_fk REFERENCES "user"(id) ON DELETE set null,
	created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX linkage_tag_idx ON linkage_tag (linkage_id, tag_id, user_id);
CREATE INDEX "linkage_tag_tagId_idx" ON linkage_tag (tag_id);
CREATE INDEX "linkage_tag_userId_idx" ON linkage_tag (user_id);

-- linkages' tags count like any other: in personal sets, and in keeping a tag from being deleted
CREATE OR REPLACE VIEW tag_set_member AS
	select tag_set_id, tag_id from tag_set_tag
	union
	select s.id as tag_set_id, applied.tag_id from tag_set s
		join (select user_id, tag_id from text_tag union select user_id, tag_id from persona_tag union select user_id, tag_id from linkage_tag) applied
			on applied.user_id = s.owner_id;

CREATE OR REPLACE FUNCTION delete_unused_tag() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	-- locked first, so that a use being added at the same moment is seen
	PERFORM 1 FROM tag WHERE id = OLD.tag_id FOR UPDATE;
	DELETE FROM tag t WHERE t.id = OLD.tag_id AND NOT t.imported
		AND NOT EXISTS (SELECT 1 FROM text_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM persona_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM linkage_tag WHERE tag_id = t.id)
		AND NOT EXISTS (SELECT 1 FROM tag_set_tag WHERE tag_id = t.id);
	RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER linkage_tag_unused AFTER DELETE ON linkage_tag
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delete_unused_tag();

COMMIT;
