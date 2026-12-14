-- Adds attribute sets: sets of flat attributes (fixed number, variable number, yes/no, free text) that users make and
-- assign to characters, many to many, with a value per attribute per character.
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-attribute-sets.sql
-- (locally: docker exec -i exegeezer psql -U postgres exegeezer -v ON_ERROR_STOP=1 < scripts/migrate-attribute-sets.sql)
-- It only adds, so code from before it goes on working. The stock sets come from `node scripts/seed-attribute-sets.mjs`.
BEGIN;

CREATE TABLE attribute_set (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	owner_id text NOT NULL CONSTRAINT attribute_set_owner_id_user_id_fk REFERENCES "user"(id) ON DELETE cascade,
	name text NOT NULL,
	description text,
	stock boolean NOT NULL DEFAULT false,
	source text,
	licence text,
	credit text,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX "attribute_set_ownerId_idx" ON attribute_set (owner_id);

CREATE TABLE attribute (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	set_id uuid NOT NULL CONSTRAINT attribute_set_id_attribute_set_id_fk REFERENCES attribute_set(id) ON DELETE cascade,
	name text NOT NULL,
	description text,
	kind text NOT NULL,
	minimum integer,
	maximum integer,
	position integer NOT NULL DEFAULT 0,
	CONSTRAINT attribute_kind_check CHECK (kind in ('fixed', 'variable', 'binary', 'text'))
);
CREATE INDEX "attribute_setId_idx" ON attribute (set_id);

CREATE TABLE character_attribute_set (
	character_id uuid NOT NULL CONSTRAINT character_attribute_set_character_id_character_id_fk REFERENCES character(id) ON DELETE cascade,
	set_id uuid NOT NULL CONSTRAINT character_attribute_set_set_id_attribute_set_id_fk REFERENCES attribute_set(id) ON DELETE restrict,
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT character_attribute_set_character_id_set_id_pk PRIMARY KEY (character_id, set_id)
);
CREATE INDEX "character_attribute_set_setId_idx" ON character_attribute_set (set_id);

CREATE TABLE character_attribute_value (
	character_id uuid NOT NULL CONSTRAINT character_attribute_value_character_id_character_id_fk REFERENCES character(id) ON DELETE cascade,
	attribute_id uuid NOT NULL CONSTRAINT character_attribute_value_attribute_id_attribute_id_fk REFERENCES attribute(id) ON DELETE cascade,
	number integer,
	maximum integer,
	flag boolean,
	text text,
	CONSTRAINT character_attribute_value_character_id_attribute_id_pk PRIMARY KEY (character_id, attribute_id)
);
CREATE INDEX "character_attribute_value_attributeId_idx" ON character_attribute_value (attribute_id);

COMMIT;
