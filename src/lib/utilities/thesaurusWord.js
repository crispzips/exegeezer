import { STOPWORDS } from './stopwords.js';

/** the fewest letters a word needs before it is looked up */
export const MIN_LETTERS = 3;

/**
 * The word the thesaurus should offer synonyms for: the word that ends at the caret (the text is Markdown), or null when there is none.
 * Not looked up: a word of fewer than MIN_LETTERS letters, a stop word, a word with anything but plain letters about it (a number,
 * a contraction, a hyphenated word, a link, an address), a word inside italics, code or a link's address, a word still being
 * typed in the middle (a letter follows the caret), and a capitalised word except at the start of a sentence (so that names are left alone).
 * @param {string} text
 * @param {number} caret
 * @returns {{ word: string, start: number, end: number } | null}
 */
export function wordToLookUp(text, caret) {
	if (caret < MIN_LETTERS || caret > text.length) return null;
	if (/[\p{L}\p{N}_'’-]/u.test(text[caret] ?? '')) return null; // the caret is inside a word, or the word goes on
	const run = /[A-Za-z]+$/.exec(text.slice(0, caret));
	if (!run) return null;
	const word = run[0];
	const start = caret - word.length;
	if (word.length < MIN_LETTERS) return null;
	// what comes just before it must be a break (or the opening of one), not the middle of something else ("don't", "well-known", "a@b", "file.txt", "é")
	const prev = text[start - 1];
	if (prev !== undefined && !/[\s("“‘[*_>]/u.test(prev)) return null;
	const lower = word.toLowerCase();
	if (STOPWORDS.has(lower)) return null;

	const before = text.slice(0, start);
	// italics ('*' or '_' left open), code (a backtick left open) and a link's address
	const bare = before.replace(/\\[*_`]/g, '').replace(/\*\*|__/g, '');
	const marks =
		(bare.match(/\*/g) ?? []).length +
		(bare.match(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu) ?? []).length;
	if (marks % 2 === 1) return null;
	if ((bare.match(/`/g) ?? []).length % 2 === 1) return null;
	if (/\]\([^)]*$/.test(bare)) return null;

	if (/^[A-Z]/.test(word) && !startsSentence(before)) return null;
	return { word: lower, start, end: caret };
}

/** whether what comes before a word leaves it first in its sentence (or in its paragraph, after a header or list marker) @param {string} before */
function startsSentence(before) {
	const b = before.replace(/[\s*_"'“‘([]+$/u, '');
	return b === '' || /^(?:#{1,6}|>|[-+*]|\d+[.)])$/.test(b) || /[.?!…]$/.test(b);
}
