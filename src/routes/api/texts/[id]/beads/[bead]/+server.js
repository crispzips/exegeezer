import { json } from '@sveltejs/kit';
import { editBead, moveBead, removeBead } from '#lib/server/beadwork.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

const answer = (/** @type {Awaited<ReturnType<typeof removeBead>>} */ done) => (done.ok ? json(done) : json({ message: done.message }, { status: done.status }));

/** Move a bead (`{ q, r }`, which breaks its linkages) or change a paragraph bead's words (any of `{ text, title, description }`). */
export async function PATCH({ params, request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	return answer(body.q !== undefined || body.r !== undefined ? await moveBead(params.id, locals, params.bead, { q: body.q, r: body.r }) : await editBead(params.id, locals, params.bead, body));
}

/** Remove a bead. */
export async function DELETE({ params, locals }) {
	signedIn(locals);
	return answer(await removeBead(params.id, locals, params.bead));
}
