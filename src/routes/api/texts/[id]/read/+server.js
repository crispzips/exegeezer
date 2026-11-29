import { json, error } from '@sveltejs/kit';
import { markRead } from '#lib/server/texts.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

/** Mark a text as read by the requester, or not: `{ read }`. */
export async function POST({ params, request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	if (typeof body.read !== 'boolean') error(400, 'Say whether it is read');
	if (!(await markRead(params.id, locals, body.read))) error(404, 'No such text');
	return json({ ok: true });
}
