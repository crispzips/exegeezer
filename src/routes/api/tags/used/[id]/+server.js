import { json, error } from '@sveltejs/kit';
import { renameTag, tagCalled, usedTag, useInstead } from '#lib/server/tags.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The signed-in user and the tag asked about, with all there is to tell them of it, if they have used it. */
async function used({ params, locals }) {
	if (!locals.user) error(401, 'Sign in to use tags');
	const tag = UUID.test(params.id) ? await usedTag(locals.user.id, params.id) : null;
	if (!tag) error(404, 'You have not used that tag');
	return { userId: locals.user.id, tag };
}

/** One of the signed-in user's tags: its properties and what they have put it on. */
export async function GET(event) {
	return json((await used(event)).tag);
}

/**
 * Rename it: `{ name }`. Only a personal tag that nobody else has used. Where another tag has the name, the answer
 * (409) says which, as `existing`; sending its id too, `{ name, existing }`, puts that tag in this one's place on all
 * this one is on. Either way the answer is the tag the user now has there.
 */
export async function PATCH(event) {
	const { userId, tag } = await used(event);
	const body = await event.request.json().catch(() => null);
	const name = typeof body?.name === 'string' ? body.name.slice(0, 200) : '';
	const existing =
		typeof body?.existing === 'string' && UUID.test(body.existing) ? body.existing : null;
	const outcome = existing
		? await useInstead(userId, tag.id, existing, name)
		: await renameTag(userId, tag.id, name);
	if (outcome === 'blank') error(400, 'Enter a name for the tag.');
	if (outcome === 'refused') error(403, 'This tag can’t be edited.');
	if (outcome === 'gone') error(409, 'That tag has changed. Try the name again.');
	if (outcome === 'taken') {
		const message = 'There is already a tag of that name.';
		return json({ message, existing: await tagCalled(name) }, { status: 409 });
	}
	return json(await usedTag(userId, existing ?? tag.id));
}
