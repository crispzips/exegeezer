import { json, error } from '@sveltejs/kit';
import { claimText } from '#lib/server/texts.js';
import { signedIn } from '#lib/server/reply.js';

/** Claim a text being previewed (found in an outside library): it becomes an ordinary draft of the requester's. */
export async function POST({ params, locals }) {
	signedIn(locals);
	if (!(await claimText(params.id, locals))) error(404, 'There is no such text to claim');
	return json({ ok: true });
}
