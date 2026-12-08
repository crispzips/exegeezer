import { json } from '@sveltejs/kit';
import { visitBead } from '#lib/server/beadwork.js';
import { signedIn } from '#lib/server/reply.js';

/** Visit a bead: read that part of the story, which unlocks the beads that need it. Responds with the beadwork as the reader now sees it. */
export async function POST({ params, locals }) {
	signedIn(locals);
	const done = await visitBead(params.id, locals, params.bead);
	return done.ok ? json(done) : json({ message: done.message }, { status: done.status });
}
