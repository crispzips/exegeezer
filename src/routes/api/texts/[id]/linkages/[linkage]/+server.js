import { json } from '@sveltejs/kit';
import { editLinkage, removeLinkage } from '#lib/server/beadwork.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

const answer = (/** @type {Awaited<ReturnType<typeof removeLinkage>>} */ done) => (done.ok ? json(done) : json({ message: done.message }, { status: done.status }));

/** Change a linkage: any of `{ title, description, direction }`. Its tags are changed at `/api/tags/linkage/<id>`. */
export async function PATCH({ params, request, locals }) {
	signedIn(locals);
	return answer(await editLinkage(params.id, locals, params.linkage, await bodyOf(request)));
}

/** Break a linkage. */
export async function DELETE({ params, locals }) {
	signedIn(locals);
	return answer(await removeLinkage(params.id, locals, params.linkage));
}
