import { error, json } from '@sveltejs/kit';
import { and, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { text_ } from '#lib/server/db/schema.js';
import { readableBy, UUID } from '#lib/server/access.js';
import { requireAdmin } from '#lib/server/admin.js';
import { tagInUse } from '#lib/server/tags.js';

/** Everything about a tag anyone has used, for the admin page. Texts the admin may open are marked so. */
export const GET = async ({ locals, params }) => {
	requireAdmin(locals);
	const found = UUID.test(params.id) ? await tagInUse(params.id) : null;
	if (!found) error(404, 'Tag not found');
	const ids = [...found.texts, ...found.commentaries].flatMap((t) => (t ? [t.id] : []));
	const open = new Set(
		ids.length
			? (await db.select({ id: text_.id }).from(text_).where(and(inArray(text_.id, ids), readableBy(/** @type {NonNullable<App.Locals['user']>} */ (locals.user).id)))).map((t) => t.id)
			: []
	);
	const marked = (/** @type {typeof found.texts} */ list) => list.map((t) => t && { ...t, open: open.has(t.id) });
	return json({ ...found, texts: marked(found.texts), commentaries: marked(found.commentaries) });
};
