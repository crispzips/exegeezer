import { json, error } from '@sveltejs/kit';
import { setCharacterLook } from '#lib/server/texts.js';
import { LOCKED_MESSAGE } from '#lib/textStatus.js';
import { parseLook } from '#lib/utilities/characterLooks.js';
import { jsonOf, signedIn } from '#lib/server/reply.js';

/** Set how a character looks in a text: `{ characterId, image, color, initials }`, each of the three null for its default. */
export async function PUT({ params, request, locals }) {
	signedIn(locals);
	const body = await jsonOf(request, 'This change is too large to save.');
	const look = parseLook(body);
	if (!look || typeof body.characterId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.characterId)) error(400, 'A picture must be a web address, a colour a theme hue or #rrggbb, and initials at most four letters.');
	const set = await setCharacterLook(params.id, locals, body.characterId, look);
	if (set === 'locked') error(409, LOCKED_MESSAGE);
	if (!set) error(404, 'No such character in a text of yours');
	return json(look);
}
