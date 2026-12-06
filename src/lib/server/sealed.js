import { and, eq, lte, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { text_ } from '#lib/server/db/schema.js';
import { syncCommentaries } from '#lib/server/commentaries.js';
import { reconsider } from '#lib/server/consent.js';
import { publishDistillatesOf } from '#lib/server/distillates.js';

/**
 * Publish every sealed text whose time has come: it becomes published, and public if it wasn't, as of that time, with
 * all its distillates (sealed with it). Run
 * before each request is answered (hooks.server.js), so nobody finds such a text still sealed, or saves a change to it.
 */
export async function publishDue() {
	const due = and(eq(text_.productionStatus, 'sealed'), lte(text_.publishAt, new Date()));
	// (the usual case, with nothing to do, takes one look)
	if (!(await db.select({ id: text_.id }).from(text_).where(due).limit(1)).length) return;
	const published = await db.transaction(async (tx) => {
		const rows = await tx
			.update(text_)
			.set({ productionStatus: 'published', visibility: 'public', publishAt: null, publishedAt: sql`${text_.publishAt}`, updatedAt: sql`${text_.publishAt}` })
			.where(due)
			.returning({ id: text_.id, at: text_.publishedAt });
		for (const r of rows) {
			await publishDistillatesOf(tx, r.id, undefined, /** @type {Date} */ (r.at));
			await syncCommentaries(tx, r.id);
		}
		return rows;
	});
	// what was waiting for agreement may make no sense now
	for (const r of published) await reconsider(r.id);
}
