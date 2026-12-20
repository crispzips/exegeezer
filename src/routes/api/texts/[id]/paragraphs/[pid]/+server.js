import { error, json } from '@sveltejs/kit';
import { propose } from '#lib/server/consent.js';
import { assignParagraph, leaveParagraph, paragraphInfo, unlockParagraph } from '#lib/server/paragraphs.js';
import { bodyOf, reply, signedIn } from '#lib/server/reply.js';

/** Who a paragraph is assigned to, whether it is locked, and what the requester may do with it. */
export async function GET({ params, locals }) {
	const info = await paragraphInfo(signedIn(locals), params.id, params.pid);
	if (!info) error(404, 'No such paragraph');
	return json(info);
}

/**
 * Lock, unlock, assign or delete a paragraph: `{ action: 'lock', personaId? }` (the author persona that locks it, by default the first of theirs; with
 * several authors it waits for the others' agreement), `{ action: 'unlock' }`, `{ action: 'assign', personaId, role }`,
 * `{ action: 'leave', personaId }` or `{ action: 'delete' }` (also waits for every author when there are several).
 */
export async function POST({ params, request, locals }) {
	const uid = signedIn(locals);
	const body = await bodyOf(request);
	const info = await paragraphInfo(uid, params.id, params.pid);
	if (!info) error(404, 'No such paragraph');
	const done = (/** @type {import('#lib/server/paragraphs.js').Done} */ r) => (r.ok ? json({ done: true }) : json({ message: r.message }, { status: /** @type {number} */ (/** @type {any} */ (r).status) }));
	switch (body.action) {
		case 'lock':
			// (as the persona given, or else the first of theirs that authors it)
			if (!info.asAuthor.length || (body.personaId !== undefined && !info.asAuthor.includes(body.personaId))) error(403, 'Only an assigned author can lock a paragraph.');
			return reply(await propose(uid, { action: 'paragraph_lock', textId: params.id, payload: { paragraphId: params.pid, personaId: body.personaId ?? info.asAuthor[0] } }));
		case 'delete':
			return reply(await propose(uid, { action: 'paragraph_delete', textId: params.id, payload: { paragraphId: params.pid } }));
		case 'unlock':
			return done(await unlockParagraph(uid, params.pid));
		case 'assign':
			return done(await assignParagraph(uid, params.id, params.pid, String(body.personaId), String(body.role)));
		case 'leave':
			return done(await leaveParagraph(uid, params.pid, String(body.personaId)));
		default:
			error(400, 'Choose lock, unlock, assign, leave or delete.');
	}
}
