import data from './archaicWords.json' with { type: 'json' };

/**
 * The words Wiktionary labels archaic or obsolete in every sense, built by scripts/archaic-words.mjs from the Wiktextract data
 * (https://kaikki.org); Wiktionary's text is CC BY-SA.
 */
const WORDS = new Map(Object.entries(data.words));
/** those that, capitalised, are also names in current use */
const NAMES = new Set(data.names);

/** A term's entry, or undefined. @param {string} term */
export function archaic(term) {
	const lower = term.toLowerCase();
	const word = WORDS.has(term) ? term : NAMES.has(lower) ? '' : lower;
	const senses = WORDS.get(word);
	return senses && { word, senses };
}
