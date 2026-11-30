import { json } from '@sveltejs/kit';
import { addBead } from '#lib/server/beadwork.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

/**
 * Put a bead on a beadwork: `{ q, r }` for an empty paragraph, `{ q, r, from: { textId, paragraphId } }` for a copy of
 * a paragraph of a linear text, or `{ q, r, textId }` for a text bubble. Responds with the beadwork.
 */
export async function POST({ params, request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	const done = await addBead(params.id, locals, { q: body.q, r: body.r, textId: body.textId, from: body.from });
	return done.ok ? json(done) : json({ message: done.message }, { status: done.status });
}
