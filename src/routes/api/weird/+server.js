import { error, json } from '@sveltejs/kit';
import { rankOf } from '#lib/server/wordFrequencies.js';
import { STOPWORDS } from '#lib/utilities/stopwords.js';

/** the most terms in one request */
const MOST = 2000;

/** How common each word is: `{ terms: [string] }` to `{ found: { term: "place|word" } }` (place 0: in no list). Nothing leaves the server. */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in to use Rare words');
	const body = await request.json().catch(() => null);
	if (!Array.isArray(body?.terms) || body.terms.length > MOST) error(400, `At most ${MOST} terms`);
	const found = Object.fromEntries(
		body.terms
			.filter((/** @type {unknown} */ t) => typeof t === 'string' && t.length <= 40 && /^\p{L}[\p{L}\p{M}]*$/u.test(t) && !STOPWORDS.has(t.toLowerCase()))
			.map((/** @type {string} */ t) => [t, `${rankOf(t)}|${t.toLowerCase()}`])
	);
	return json({ found });
}
