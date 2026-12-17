import { error, json } from '@sveltejs/kit';
import { STOPWORDS } from '#lib/utilities/stopwords.js';
import { modernize } from '#lib/server/modernize.js';

/** the most synonyms offered */
const SHOWN = 5;
/** words already asked of Datamuse (a lookup is the typed word alone: none of the text goes out), kept so that the same word is not asked twice */
const KNOWN = new Map();
const KEPT = 5000;

/** Synonyms of one word (early spellings read as modern: ſ, macrons, u/v, i/j), from Datamuse (https://www.datamuse.com/api/, "means like"): `?word=`. Up to five, the word itself and stop words left out. */
export async function GET({ url, locals }) {
	if (!locals.user) error(401, 'Sign in to use the thesaurus');
	// (the word as it is read in the text may be an old spelling: Datamuse is asked the modern one)
	const word = modernize(url.searchParams.get('word') ?? '').toLowerCase();
	if (!/^[a-z][a-z'-]{0,29}$/.test(word)) error(400, 'One word');
	let found = KNOWN.get(word);
	if (!found) {
		try {
			const res = await fetch(`https://api.datamuse.com/words?ml=${encodeURIComponent(word)}&max=15`, {
				signal: AbortSignal.timeout(4000)
			});
			if (!res.ok) return json({ words: [] });
			const rows = /** @type {{ word: string }[]} */ (await res.json());
			found = rows
				.map((r) => r.word)
				.filter((w) => w !== word && /^[a-z]+$/.test(w) && !STOPWORDS.has(w))
				.slice(0, SHOWN);
		} catch {
			return json({ words: [] }); // Datamuse is down or slow: nothing is offered (and nothing is remembered)
		}
		if (KNOWN.size >= KEPT) KNOWN.delete(KNOWN.keys().next().value);
		KNOWN.set(word, found);
	}
	return json({ words: found });
}
