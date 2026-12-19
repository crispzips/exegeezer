import { STOPWORDS } from './stopwords.js';

/**
 * The words and phrases of a passage that might have a Wikipedia article, with their places in it.
 * Three kinds: runs of capitalised words ("Council of Trent"), pairs of words ("natural selection") and single words.
 * A candidate's `term` is what is looked up; a `proper` one is taken for a noun, the others are checked (see /api/wikipedia).
 * @typedef {{ term: string, proper: boolean, det: boolean, start: number, end: number }} Candidate
 */

const WORD = /\p{L}[\p{L}\p{M}]*(?:['’-]\p{L}[\p{L}\p{M}]*)*/gu;
/** little words allowed inside a name */
const JOINERS = new Set(['of', 'the', 'de', 'del', 'da', 'di', 'van', 'von', 'al', 'ibn']);
/** the most words in a name */
const LONGEST = 5;

/** words a noun follows: with one of these before it, a word that can be a noun is taken as one ("a fly") */
const DETERMINERS = new Set(['a', 'an', 'the', 'this', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their']);

/** @param {string} w */
const plain = (w) => w.replace(/['’]s$/, '');
/** @param {string} w */
const little = (w) => w.length < 3 || STOPWORDS.has(w.toLowerCase());
/** @param {string} w */
const capital = (w) => /^\p{Lu}/u.test(w);

/** @param {string} text @returns {Candidate[]} */
export function candidates(text) {
	const words = [...text.matchAll(WORD)].map((m) => ({
		word: m[0],
		start: m.index,
		end: m.index + m[0].length,
		// a sentence's first word wears a capital whether or not it is a name
		first: /(^|[.!?]["'”’)\]]*\s)\s*["'“‘([]*$/.test(text.slice(Math.max(0, m.index - 12), m.index))
	}));
	/** whether word `i` follows the one before it with only a space between @param {number} i */
	const joined = (i) => i > 0 && i < words.length && /^\s+$/.test(text.slice(words[i - 1].end, words[i].start));
	/** @type {Candidate[]} */
	const out = [];
	/** @param {number} i @param {number} j @param {string} term @param {boolean} proper */
	const add = (i, j, term, proper) => out.push({ term: plain(term), proper, det: joined(i) && DETERMINERS.has(words[i - 1].word.toLowerCase()), start: words[i].start, end: words[j].start + plain(words[j].word).length });

	for (let i = 0; i < words.length; i++) {
		const a = words[i];
		if (little(a.word)) continue;
		if (capital(a.word)) {
			// every name starting here, so that the longest one with an article wins
			for (let j = i + 1; j < words.length && j < i + LONGEST && joined(j); j++) {
				if (capital(words[j].word)) add(i, j, words.slice(i, j + 1).map((w) => w.word).join(' '), true);
				else if (!JOINERS.has(words[j].word)) break;
			}
		}
		const proper = capital(a.word) && !a.first;
		add(i, i, proper ? a.word : a.word.toLowerCase(), proper);
		const b = words[i + 1];
		if (b && joined(i + 1) && !little(b.word) && !capital(b.word) && !proper) add(i, i + 1, `${a.word} ${b.word}`.toLowerCase(), false);
	}
	return out;
}

/**
 * Of the candidates that have articles, those to mark: the longest first, none overlapping another.
 * @param {Candidate[]} found @param {Map<string, string | null>} titles term to article title (null: none)
 */
export function chosen(found, titles) {
	/** @type {(Candidate & { title: string })[]} */
	const out = [];
	for (const c of [...found].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start)) {
		const title = titles.get(c.term);
		if (title && !out.some((o) => c.start < o.end && o.start < c.end)) out.push({ ...c, title });
	}
	return out;
}
