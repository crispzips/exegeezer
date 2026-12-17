import { json, error } from '@sveltejs/kit';
import { searchSource, SourceError } from '#lib/server/sources/index.js';

/** a year from a query string, or undefined @param {string | null} s */
const year = (s) => (s && /^-?\d{1,4}$/.test(s) ? Number(s) : undefined);

/** Search one source: `?q=words` (`&whole=1` for complete works only, `&language=Greek` for texts in one language, `&from=1600&to=1650` for texts from those years; results with no date are kept). Responds with `{ results: [{ id, title, author, detail, url }] }`. */
export async function GET({ params, url, locals }) {
	if (!locals.user) error(401, 'Sign in to import texts');
	try {
		return json({ results: await searchSource(params.source, url.searchParams.get('q') ?? '', { wholeOnly: url.searchParams.get('whole') === '1', language: url.searchParams.get('language') || undefined, from: year(url.searchParams.get('from')), to: year(url.searchParams.get('to')) }) });
	} catch (err) {
		if (err instanceof SourceError) error(/** @type {any} */ (err.status), err.message);
		throw err;
	}
}
