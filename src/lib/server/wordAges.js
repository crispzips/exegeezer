import ages from './wordAges.json' with { type: 'json' };

/**
 * Which words Wikipedia mode looks up: those learned late. The ages are the age-of-acquisition ratings of Kuperman,
 * Stadthagen-Gonzalez and Brysbaert (2012), as given in "AI Generated Print AoA Estimates for Kuperman et al. (2012)"
 * from Green, Kong, Brysbaert and Keogh (2025), https://osf.io/ch48r, CC BY 4.0.
 */
export const FROM_AGE = 13;

const AGES = new Map(Object.entries(ages));
const IRREGULAR = /** @type {Record<string, string>} */ ({ men: 'man', women: 'woman', children: 'child', people: 'person', feet: 'foot', teeth: 'tooth', geese: 'goose', mice: 'mouse' });
/** endings of plurals and other forms, and what each may stand for (the ratings are of dictionary forms) */
const FORMS = /** @type {[RegExp, string][]} */ ([[/['’]s$/, ''], [/s$/, ''], [/es$/, ''], [/ies$/, 'y'], [/ves$/, 'f'], [/ves$/, 'fe'], [/d$/, ''], [/ed$/, ''], [/ied$/, 'y'], [/ing$/, ''], [/ing$/, 'e'], [/ly$/, '']]);

/** The age a word, or the word it is a form of, is learned at; undefined when the ratings don't have it. @param {string} word */
export function ageOf(word) {
	const w = word.toLowerCase();
	const direct = AGES.get(w) ?? AGES.get(IRREGULAR[w]);
	if (direct !== undefined) return direct;
	for (const [end, to] of FORMS) {
		const age = end.test(w) ? AGES.get(w.replace(end, to)) : undefined;
		if (age !== undefined) return age;
	}
}

/**
 * Whether a term (not a name) is worth looking up: a single word learned late, or in none of the ratings (so likely rare);
 * two words, if either is learned late.
 * @param {string} term
 */
export function isAdvanced(term) {
	const found = term.split(' ').map(ageOf);
	return found.length === 1 ? (found[0] ?? Infinity) >= FROM_AGE : found.some((a) => a !== undefined && a >= FROM_AGE);
}
