-- Adds multivocality: a paragraph's place in a text can be given to one character (who speaks it). Only paragraphs
-- have voices, not section headers. If the character is deleted the paragraph goes back to no one.
-- Run once, as one transaction:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-multivocality.sql
-- It only adds, and every paragraph starts with no voice, so code from before it goes on working.
BEGIN;

ALTER TABLE text_item ADD COLUMN character_id uuid CONSTRAINT text_item_character_id_character_id_fk REFERENCES character(id) ON DELETE set null;
CREATE INDEX "text_item_characterId_idx" ON text_item (character_id);
ALTER TABLE text_item ADD CONSTRAINT text_item_voice_check CHECK (character_id is null or paragraph_id is not null);

COMMIT;
