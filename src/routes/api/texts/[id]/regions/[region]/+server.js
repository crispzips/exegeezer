import { json } from '@sveltejs/kit';
import { editRegion, removeRegion } from '#lib/server/beadwork.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

const answer = (/** @type {Awaited<ReturnType<typeof removeRegion>>} */ done) => (done.ok ? json(done) : json({ message: done.message }, { status: done.status }));

/** Change a region: any of `{ title, description, color, add, remove }`, the last two being beads' ids. */
export async function PATCH({ params, request, locals }) {
	signedIn(locals);
	return answer(await editRegion(params.id, locals, params.region, await bodyOf(request)));
}

/** Delete a region; its beads stay. */
export async function DELETE({ params, locals }) {
	signedIn(locals);
	return answer(await removeRegion(params.id, locals, params.region));
}
