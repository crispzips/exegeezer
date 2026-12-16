import { error, json } from '@sveltejs/kit';
import { archaic } from '#lib/server/archaicWords.js';

/** the most terms in one request */
const MOST = 2000;

/** Which terms are archaic: `{ terms: [string] }` to `{ found: { term: { word, senses } } }`. Nothing leaves the server. */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in to use Archaic words');
	const body = await request.json().catch(() => null);
	if (!Array.isArray(body?.terms) || body.terms.length > MOST) error(400, `At most ${MOST} terms`);
	const found = Object.fromEntries(
		body.terms.filter((/** @type {unknown} */ t) => typeof t === 'string' && t.length <= 100).flatMap((/** @type {string} */ t) => {
			const entry = archaic(t);
			return entry ? [[t, entry]] : [];
		})
	);
	return json({ found });
}
