/**
 * Thesaurus mode, a submode of writing mode (chosen with the toggle under the mode button): while a paragraph is being typed, the
 * word before the caret is looked up and its synonyms are offered as numbered options (see `thesaurusPicker.js`). Remembered with the settings.
 */
export const thesaurus = $state({ on: false });

/** Flip the setting. */
export function toggleThesaurus() {
	thesaurus.on = !thesaurus.on;
}
