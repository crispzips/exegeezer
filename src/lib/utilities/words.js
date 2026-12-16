/** a word: letters, with any apostrophes and hyphens inside it */
const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu;

/** the form a word is looked up in @param {string} word */
const plain = (word) => word.toLowerCase().replaceAll('’', "'");

/**
 * The word the character at `at` belongs to, or null.
 * @param {string} text @param {number} at
 * @returns {{ word: string, start: number, end: number } | null}
 */
export function wordAt(text, at) {
	for (const m of text.matchAll(WORD)) {
		const end = m.index + m[0].length;
		if (at >= m.index && at < end) return { word: plain(m[0]), start: m.index, end };
	}
	return null;
}

/**
 * The word last completed before the caret: the last one with a space or punctuation after it, leaving out one still being typed.
 * @param {string} text @param {number} caret
 * @returns {{ word: string, start: number, end: number } | null}
 */
export function lastCompletedWord(text, caret) {
	const before = text.slice(0, Math.max(0, caret));
	let found = null;
	for (const m of before.matchAll(WORD)) {
		const end = m.index + m[0].length;
		// (a hyphen or an apostrophe at the caret may yet be followed by the rest of the word)
		if (end < before.length && !/^['’-]$/.test(before.slice(end))) found = { word: plain(m[0]), start: m.index, end };
	}
	return found;
}

/**
 * Where a word (as `wordAt` gives it) stands in the text, nearest to `at`; or null.
 * @param {string} text @param {string} word @param {number} at
 * @returns {{ word: string, start: number, end: number } | null}
 */
export function nearestWord(text, word, at) {
	let found = null;
	let away = Infinity;
	for (const m of text.matchAll(WORD)) {
		const end = m.index + m[0].length;
		const gap = at < m.index ? m.index - at : Math.max(0, at - end);
		if (plain(m[0]) === word && gap < away) {
			found = { word, start: m.index, end };
			away = gap;
		}
	}
	return found;
}
