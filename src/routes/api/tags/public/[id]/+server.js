import { error, json } from '@sveltejs/kit';
import { and, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { text_ } from '#lib/server/db/schema.js';
import { readableBy, UUID } from '#lib/server/access.js';
import { tagInPublicUse } from '#lib/server/tags.js';

/** A tag as the search page tells of it: everyone's uses of it, private texts left out. Texts the asker may open are marked so. */
export const GET = async ({ locals, params }) => {
	if (!locals.user) error(401, 'Sign in to use tags');
	const found = UUID.test(params.id) ? await tagInPublicUse(params.id) : null;
	if (!found) error(404, 'Tag not found');
	const ids = [...found.texts, ...found.commentaries].flatMap((t) => (t ? [t.id] : []));
	const open = new Set(
		ids.length
			? (await db.select({ id: text_.id }).from(text_).where(and(inArray(text_.id, ids), readableBy(locals.user.id)))).map((t) => t.id)
			: []
	);
	const marked = (/** @type {typeof found.texts} */ list) => list.map((t) => t && { ...t, open: open.has(t.id) });
	return json({ ...found, texts: marked(found.texts), commentaries: marked(found.commentaries) });
};
