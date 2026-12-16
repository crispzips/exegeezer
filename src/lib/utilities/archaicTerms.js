/**
 * The words and phrases of a passage that might be archaic, with their places in it: every run of up to seven words with only spaces
 * between them (the longest that is found is marked; see `chosen` in wikiTerms.js).
 */

/** a word, with any apostrophe it opens with ('tis) */
const WORD = /['’]?\p{L}[\p{L}\p{M}]*(?:['’-]\p{L}[\p{L}\p{M}]*)*/gu;
const LONGEST = 7;

/**
 * A capital that only opens a sentence is taken off; one in the middle of a sentence is kept, as it may be a name's.
 * @param {string} text @returns {import('./wikiTerms.js').Candidate[]}
 */
export function candidates(text) {
	const words = [...text.matchAll(WORD)].map((m) => {
		const first = /(^|[.!?]["'”’)\]]*\s)\s*["'“‘([]*$/.test(text.slice(Math.max(0, m.index - 12), m.index));
		const word = m[0].replaceAll('’', "'");
		return { word: first && /^'?\p{Lu}\P{Lu}*$/u.test(word) ? word.toLowerCase() : word, start: m.index, end: m.index + m[0].length };
	});
	/** @type {import('./wikiTerms.js').Candidate[]} */
	const out = [];
	/** @param {string} term @param {number} start @param {number} end */
	const add = (term, start, end) => out.push({ term, proper: false, det: false, start, end });
	for (let i = 0; i < words.length; i++) {
		let term = '';
		for (let j = i; j < words.length && j < i + LONGEST; j++) {
			if (j > i && !/^\s+$/.test(text.slice(words[j - 1].end, words[j].start))) break;
			term += (j > i ? ' ' : '') + words[j].word;
			add(term, words[i].start, words[j].end);
		}
		const { word, start, end } = words[i];
		// the word without an opening quotation mark, or without a possessive ending
		if (word.startsWith("'")) add(word.slice(1), start + 1, end);
		if (word.endsWith("'s")) add(word.slice(0, -2), start, end - 2);
	}
	return out;
}
