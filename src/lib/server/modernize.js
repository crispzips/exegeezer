import { ageOf } from './wordAges.js';
import { modernSpelling } from './archaicWords.js';

/**
 * Early printed spelling read as modern, for the queries sent to Datamuse and Wikipedia (the text itself is never changed).
 * A word Wiktionary gives as an old spelling of another ("vnto", "councell": see `modernSpelling`) is read as that other word. Otherwise, three folds: the long s (ſ) is s; a combining macron (which stood for a dropped m or n: "co̅mon") is dropped; and u/v and i/j,
 * which were one letter each ("vnto", "haue", "iudge"), are settled by the word list of `wordAges.json`: of the ways to read a word
 * the first that is a modern word wins (the fewest changes first), and a word that is one already is left alone ("vow"). A word
 * that is in no way a listed one falls back on position: v before a consonant is u, u between vowels is v, an i opening a word
 * before a, e, o or u is j.
 */

/** the most u/v/i/j letters in a word that are tried both ways (2 to the 8th readings) */
const MOST_TOGGLES = 8;
const SWAP = /** @type {Record<string, string>} */ ({ u: 'v', v: 'u', i: 'j', j: 'i', U: 'V', V: 'U', I: 'J', J: 'I' });
const VOWELS = /[aeiou]/;

/** the folds that need no list: ſ, the macron, vv @param {string} word */
function fold(word) {
	return word
		.normalize('NFD')
		.replace(/̄/g, '')
		.normalize('NFC')
		.replaceAll('ſ', 's')
		.replace(/vv/g, 'w')
		.replace(/VV/g, 'W');
}

/** the position rules, for a word the list does not know @param {string} word */
function byPosition(word) {
	const w = word.toLowerCase();
	return [...word]
		.map((c, i) => {
			const l = w[i];
			const before = w[i - 1] ?? '';
			const after = w[i + 1] ?? '';
			if (l === 'v' && !VOWELS.test(after)) return SWAP[c];
			if (l === 'u' && VOWELS.test(before) && VOWELS.test(after) && before !== 'q') return SWAP[c];
			if (l === 'i' && i === 0 && /[aeou]/.test(after)) return SWAP[c];
			return c;
		})
		.join('');
}

/** @param {string} word @returns {string} */
export function modernWord(word) {
	const folded = fold(word);
	const lower = folded.toLowerCase();
	if (ageOf(lower) !== undefined) return folded;
	const given = modernSpelling(lower);
	if (given) return /^\p{Lu}/u.test(folded) ? given[0].toUpperCase() + given.slice(1) : given;
	const spots = [...lower].flatMap((c, i) => ('uvij'.includes(c) ? [i] : []));
	if (spots.length && spots.length <= MOST_TOGGLES) {
		/** @type {string | undefined} */
		let best;
		let fewest = Infinity;
		for (let mask = 1; mask < 1 << spots.length; mask++) {
			let changes = 0;
			const letters = [...folded];
			spots.forEach((at, bit) => {
				if (mask & (1 << bit)) {
					letters[at] = SWAP[letters[at]];
					changes++;
				}
			});
			const candidate = letters.join('');
			if (changes < fewest && ageOf(candidate.toLowerCase()) !== undefined) {
				best = candidate;
				fewest = changes;
			}
		}
		if (best) return best;
	}
	return byPosition(folded);
}

/** A word or a phrase read as modern, each word on its own. @param {string} text */
export function modernize(text) {
	return text.replace(/[\p{L}\p{M}]+/gu, modernWord);
}
