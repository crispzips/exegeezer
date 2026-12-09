import { json } from '@sveltejs/kit';
import { revertProgress } from '#lib/server/beadwork.js';
import { signedIn } from '#lib/server/reply.js';

/** Take the requester's reading progress in a text back to nothing. Responds with the beadwork as they now see it (a stringed text has none). */
export async function DELETE({ params, locals }) {
	signedIn(locals);
	const done = await revertProgress(params.id, locals);
	return done.ok ? json(done) : json({ message: done.message }, { status: done.status });
}
