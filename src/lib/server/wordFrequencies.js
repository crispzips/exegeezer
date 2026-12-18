import data from './wordFrequencies.json' with { type: 'json' };
import { modernWord } from './modernize.js';

/**
 * How common a word is: its place (1 is the commonest) among the 100,000 most frequent words of English on the web, built by
 * scripts/word-frequencies.mjs from Peter Norvig's Natural Language Corpus Data (https://norvig.com/ngrams/, counts from the Google
 * Web Trillion Word Corpus).
 */
const RANKS = new Map(data.words.map((w, i) => [w, i + 1]));

/** the place a word has in the list, or 0 when it is not among them (so it is rarer than any that are); an early spelling is read as the modern one
 * @param {string} term */
export function rankOf(term) {
	const word = modernWord(term).toLowerCase();
	return RANKS.get(word) ?? 0;
}

/** the number of words listed */
export const LISTED = RANKS.size;
