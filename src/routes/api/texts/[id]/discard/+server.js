import { json } from '@sveltejs/kit';
import { discardPreImport } from '#lib/server/texts.js';
import { signedIn } from '#lib/server/reply.js';

/** Throw away a text being previewed that was not claimed (its tab was closed). Any other text is left alone. */
export async function POST({ params, locals }) {
	signedIn(locals);
	return json({ discarded: await discardPreImport(params.id, locals) });
}
