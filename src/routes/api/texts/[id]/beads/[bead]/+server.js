import { json } from '@sveltejs/kit';
import { editBead, lockBead, moveBead, removeBead } from '#lib/server/beadwork.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

const answer = (/** @type {Awaited<ReturnType<typeof removeBead>>} */ done) => (done.ok ? json(done) : json({ message: done.message }, { status: done.status }));

/** Move a bead (`{ q, r }`, which breaks its linkages), lock or open it (`{ lock, requires }`) or change a paragraph bead's words (any of `{ text, title, description }`). */
export async function PATCH({ params, request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	if (body.q !== undefined || body.r !== undefined) return answer(await moveBead(params.id, locals, params.bead, { q: body.q, r: body.r }));
	if (body.lock !== undefined || body.requires !== undefined) return answer(await lockBead(params.id, locals, params.bead, { lock: body.lock, requires: body.requires }));
	return answer(await editBead(params.id, locals, params.bead, body));
}

/** Remove a bead. */
export async function DELETE({ params, locals }) {
	signedIn(locals);
	return answer(await removeBead(params.id, locals, params.bead));
}
