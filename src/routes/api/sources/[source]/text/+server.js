import { json, error } from '@sveltejs/kit';
import { fetchSourceText, sourceName, SourceError } from '#lib/server/sources/index.js';
import { storedSourceText } from '#lib/server/texts.js';

/**
 * One text from one source: `?id=<a result's id>`. Responds with `{ title, sourceName, sourceUrl, license, notes, details, markdown }`.
 * A text The Exegeezer already stores is served from there (see exegeezer.js): it is fetched from the source once.
 */
export async function GET({ params, url, locals }) {
	if (!locals.user) error(401, 'Sign in to import texts');
	const id = url.searchParams.get('id') ?? '';
	try {
		const name = sourceName(params.source);
		const stored = name && id && id.length <= 400 ? await storedSourceText(name, id) : null;
		return json(stored ?? (await fetchSourceText(params.source, id)));
	} catch (err) {
		if (err instanceof SourceError) error(/** @type {any} */ (err.status), err.message);
		throw err;
	}
}
