import { json, error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.js';
import { makeCast } from '#lib/server/playCast.js';
import { defaultPersonaId } from '#lib/server/personae.js';
import { jsonOf, signedIn } from '#lib/server/reply.js';

/**
 * Make the characters found in a text being imported (see speakers.js), as the requester's default persona's:
 * `{ title, characters: [{ key, name }] }`; answers `{ ids }`, the new character's id by each key. They appear in the text
 * once it is saved with paragraphs given to them.
 */
export async function POST({ request, locals }) {
	signedIn(locals);
	const body = await jsonOf(request, 'There are too many characters to save.');
	const list = body?.characters;
	const fine = (/** @type {unknown} */ v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
	if (!fine(body?.title) || !Array.isArray(list) || !list.length || list.length > 200 || !list.every((c) => fine(c?.key) && fine(c?.name))) error(400, 'characters must be a list of up to 200 { key, name }');
	const uid = /** @type {NonNullable<typeof locals.user>} */ (locals.user).id;
	const personaId = await defaultPersonaId(uid);
	const made = await db.transaction((tx) => makeCast(tx, uid, body.title, list.map((c) => ({ id: c.key, name: c.name.trim(), role: '', description: '' })), personaId));
	return json({ ids: Object.fromEntries(made) }, { status: 201 });
}
