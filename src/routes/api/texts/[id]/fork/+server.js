import { json, error } from '@sveltejs/kit';
import { forkText } from '#lib/server/texts.js';
import { signedIn } from '#lib/server/reply.js';

/** Fork a text the requester may read into their own, as COPYOF--<title>; responds with the fork's id. */
export async function POST({ params, locals }) {
	signedIn(locals);
	const made = await forkText(params.id, locals);
	if (!made.ok) error(made.status, made.message);
	return json({ id: made.id }, { status: 201 });
}
