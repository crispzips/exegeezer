import { json, error } from '@sveltejs/kit';
import { sourceLanguages, SourceError } from '#lib/server/sources/index.js';

/** The languages one source's texts can be narrowed to. Responds with `{ languages: [{ language, texts }] }`, most texts first. */
export async function GET({ params, locals }) {
	if (!locals.user) error(401, 'Sign in to import texts');
	try {
		return json({ languages: await sourceLanguages(params.source) });
	} catch (err) {
		if (err instanceof SourceError) error(/** @type {any} */ (err.status), err.message);
		throw err;
	}
}
