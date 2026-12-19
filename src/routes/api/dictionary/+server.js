import { error, json } from '@sveltejs/kit';
import { modernize } from '#lib/server/modernize.js';

/** the most senses shown */
const SHOWN = 3;
/** words already asked of Datamuse (a lookup is the word alone: none of the text goes out), kept so that the same word is not asked twice */
const KNOWN = new Map();
const KEPT = 5000;
/** Datamuse's parts of speech */
const PARTS = /** @type {Record<string, string>} */ ({ n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb' });

/** A word's definition, from Datamuse (https://www.datamuse.com/api/, which has them from Wiktionary and WordNet): `?word=`. */
export async function GET({ url, locals }) {
	if (!locals.user) error(401, 'Sign in to use the dictionary');
	const typed = (url.searchParams.get('word') ?? '').toLowerCase();
	// the word as it is read in the text may be an old spelling: Datamuse is asked the modern one, and the card still names the word as written
	const word = modernize(typed).toLowerCase();
	if (!/^[a-z][a-z'-]{0,29}$/.test(word)) error(400, 'One word');
	let found = KNOWN.get(word);
	if (!found) {
		try {
			const res = await fetch(`https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&md=d&max=1`, {
				signal: AbortSignal.timeout(4000)
			});
			if (!res.ok) return json({ word: typed, senses: [] });
			const [row] = /** @type {{ word: string, defs?: string[], defHeadword?: string }[]} */ (await res.json());
			const same = row?.word === word;
			found = {
				word: (same && row.defHeadword) || word,
				senses: ((same && row.defs) || []).slice(0, SHOWN).map((d) => {
					const [pos, ...gloss] = d.split('\t');
					return [PARTS[pos] ?? '', gloss.join(' ').trim()];
				})
			};
		} catch {
			return json({ word: typed, senses: [] }); // Datamuse is down or slow (and nothing is remembered)
		}
		if (KNOWN.size >= KEPT) KNOWN.delete(KNOWN.keys().next().value);
		KNOWN.set(word, found);
	}
	return json(word === typed ? found : { ...found, word: typed });
}
