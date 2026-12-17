import { STOPWORDS } from '#lib/utilities/stopwords.js';
import data from './glossaryWords.json' with { type: 'json' };

/**
 * The headwords of three old glossaries of the words a modern reader trips over, merged by scripts/glossary-words.mjs:
 * Onions's Shakespeare glossary (O), Trench's Select Glossary of words once used in other senses (T) and Mayhew's glossary of Bible
 * words (M). Words that the scan's text reads doubtfully (`unchecked`) are left out.
 */
export const BOOKS = /** @type {Record<string, string>} */ ({
	O: 'Onions, A Shakespeare Glossary (1911)',
	T: 'Trench, A Select Glossary of English Words Used Formerly in Senses Different from Their Present (1890)',
	M: 'Mayhew, A Select Glossary of Bible Words (1890)'
});

const unchecked = new Set(data.unchecked);
const WORDS = new Map(Object.entries(data.words).filter(([w]) => !unchecked.has(w) && !STOPWORDS.has(w)));

/** the long s as s, and a combining macron dropped (a printer's marks, not letters of the word) @param {string} term */
const folded = (term) => term.normalize('NFD').replace(/̄/g, '').normalize('NFC').replaceAll('ſ', 's');

/**
 * A term's entry, or undefined: the headword and the glossaries that list it, in the order Shakespeare, Bible, Trench.
 * @param {string} term @returns {{ word: string, books: string[] } | undefined}
 */
export function glossary(term) {
	const word = folded(term).toLowerCase();
	const from = WORDS.get(word);
	return from === undefined ? undefined : { word, books: [...'OMT'].filter((b) => from.includes(b)).map((b) => BOOKS[b]) };
}
