import { json, error } from '@sveltejs/kit';
import { newCommentary } from '#lib/server/texts.js';
import { signedIn } from '#lib/server/reply.js';

/** Begin another commentary of the requester's on a text, empty; responds with its id. */
export async function POST({ params, locals }) {
	signedIn(locals);
	const made = await newCommentary(params.id, locals);
	if (!made.ok) error(made.status, made.message);
	return json({ id: made.id }, { status: 201 });
}
