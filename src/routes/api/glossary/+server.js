import { error, json } from '@sveltejs/kit';
import { glossary } from '#lib/server/glossaryWords.js';

/** the most terms in one request */
const MOST = 2000;

/** Which terms are in the old glossaries: `{ terms: [string] }` to `{ found: { term: { word, books } } }`. Nothing leaves the server. */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in to use Glossary');
	const body = await request.json().catch(() => null);
	if (!Array.isArray(body?.terms) || body.terms.length > MOST) error(400, `At most ${MOST} terms`);
	const found = Object.fromEntries(
		body.terms.filter((/** @type {unknown} */ t) => typeof t === 'string' && t.length <= 100).flatMap((/** @type {string} */ t) => {
			const entry = glossary(t);
			return entry ? [[t, entry]] : [];
		})
	);
	return json({ found });
}
