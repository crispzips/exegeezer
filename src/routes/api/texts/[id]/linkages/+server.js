import { json } from '@sveltejs/kit';
import { addLinkage } from '#lib/server/beadwork.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

/** Link two beads that share a side: `{ a, b, direction? }`, the direction told from `a`. Responds with the beadwork. */
export async function POST({ params, request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	const done = await addLinkage(params.id, locals, body.a, body.b, body.direction);
	return done.ok ? json(done) : json({ message: done.message }, { status: done.status });
}
