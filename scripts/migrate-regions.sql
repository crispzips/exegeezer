-- Adds beadwork regions. Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-regions.sql
-- It only adds tables, so code from before it goes on working.
BEGIN;

CREATE TABLE region (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	text_id uuid NOT NULL CONSTRAINT region_text_id_text_id_fk REFERENCES text(id) ON DELETE cascade,
	title text,
	description text,
	color text,
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT region_color_check CHECK (color is null or color in ('orange', 'red', 'magenta', 'violet', 'blue', 'cyan', 'green'))
);
CREATE INDEX "region_textId_idx" ON region (text_id);

CREATE TABLE region_bead (
	region_id uuid NOT NULL CONSTRAINT region_bead_region_id_region_id_fk REFERENCES region(id) ON DELETE cascade,
	bead_id uuid NOT NULL CONSTRAINT region_bead_bead_id_bead_id_fk REFERENCES bead(id) ON DELETE cascade,
	CONSTRAINT region_bead_region_id_bead_id_pk PRIMARY KEY (region_id, bead_id)
);
CREATE INDEX "region_bead_beadId_idx" ON region_bead (bead_id);

COMMIT;
