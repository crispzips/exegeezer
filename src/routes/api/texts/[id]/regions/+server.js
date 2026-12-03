import { json } from '@sveltejs/kit';
import { addRegion } from '#lib/server/beadwork.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

/** Make a region of a beadwork: any of `{ title, description, color, beads }`. Responds with the beadwork. */
export async function POST({ params, request, locals }) {
	signedIn(locals);
	const done = await addRegion(params.id, locals, await bodyOf(request));
	return done.ok ? json(done) : json({ message: done.message }, { status: done.status });
}
