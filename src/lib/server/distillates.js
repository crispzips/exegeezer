import { and, asc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { distillate, persona, text_, textAuthor, textItem, user, userPersona } from '#lib/server/db/schema.js';
import { standing } from '#lib/server/access.js';
import { SEALED_DISTILLATE_MESSAGE, isPalimpsest, wasPublished } from '#lib/textStatus.js';
import { distillateProblem } from '#lib/distillate.js';

/**
 * Distillates (see distillate.js and the `distillate` table). The authors of a text write them on its paragraphs and
 * sections, as many as they like. A distillate has a publication status of its own, apart from its text's: it is
 * published when its `published_at` is set, and from then on can't be changed or deleted. That happens
 * - when its text is published, if whoever published it chose to publish all its distillates;
 * - when its text is sealed: it is sealed with it (none can then be added, changed or deleted), and published at its time;
 * - when one of the text's authors publishes it by itself, once the text is published (publishDistillates);
 * - for a comment's distillate, still with the comment: once the comment is in public memory (marked public on a text
 *   published in public).
 * Once a text is published, its unpublished distillates are seen only by its authors and editors.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHUNK = 5000;

/** @typedef {import('#lib/distillate.js').Distillate} Distillate */

/** @param {App.Locals} locals */
const owner = (locals) => locals.user?.id ?? null;

/**
 * Which of these paragraphs are comments in public memory, so that their distillates are fixed.
 * @param {string[]} ids paragraph and section ids
 * @returns {Promise<Set<string>>}
 */
export async function publicComments(ids) {
	/** @type {Set<string>} */
	const out = new Set();
	for (let k = 0; k < ids.length; k += CHUNK) {
		const some = ids.slice(k, k + CHUNK);
		const list = sql.join(some.map((id) => sql`${id}::uuid`), sql`, `);
		const rows = /** @type {{ id: string }[]} */ ([
			...(await db.execute(sql`
				select p.id from paragraph p
					join comment c on c.body_paragraph_id = p.id
					join text m on m.id = c.commentary_id
					join text r on r.id = m.commentary_on and r.visibility = 'public' and r.production_status in ('published', 'recanted', 'burned')
						and (r.production_status = 'published' or coalesce(r.repressed_from, 'published') = 'published')
				where p.public and p.id in (${list})`))
		]);
		for (const r of rows) out.add(r.id);
	}
	return out;
}

/**
 * Which of these paragraphs and sections are in a sealed text, so that their distillates are sealed with it.
 * @param {string[]} ids paragraph and section ids
 * @returns {Promise<Set<string>>}
 */
export async function sealedItems(ids) {
	/** @type {Set<string>} */
	const out = new Set();
	for (let k = 0; k < ids.length; k += CHUNK) {
		const some = ids.slice(k, k + CHUNK);
		const rows = await db
			.select({ p: textItem.paragraphId, s: textItem.sectionId })
			.from(textItem)
			.innerJoin(text_, and(eq(text_.id, textItem.textId), eq(text_.productionStatus, 'sealed'), ne(text_.type, 'commentary')))
			.where(or(inArray(textItem.paragraphId, some), inArray(textItem.sectionId, some)));
		for (const r of rows) out.add(/** @type {string} */ (r.p ?? r.s));
	}
	return out;
}

/**
 * Publish distillates of a text's paragraphs and sections, as its publication goes ahead: all of them (`ids` left out),
 * or those named. Those published already are left as they were.
 * @param {Pick<typeof db, 'execute'>} conn
 * @param {string} textId
 * @param {string[]} [ids] distillate ids
 * @param {Date} [at]
 */
export async function publishDistillatesOf(conn, textId, ids, at = new Date()) {
	if (ids && !ids.length) return [];
	const only = ids ? sql`and d.id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})` : sql``;
	const rows = await conn.execute(sql`
		update distillate d set published_at = ${at.toISOString()}::timestamp
		from text_item i
		where i.text_id = ${textId} and (i.paragraph_id = d.paragraph_id or i.section_id = d.section_id) and d.published_at is null ${only}
		returning d.id`);
	return [...rows].map((r) => /** @type {string} */ (r.id));
}

/**
 * The distillates of these paragraphs and sections, oldest first, as the requester sees them.
 * @param {string[]} ids paragraph and section ids
 * @param {string | null} uid the requester
 * @param {boolean} [publishedOnly] leave out those not published (for those who aren't among a published text's authors or editors)
 * @returns {Promise<Map<string, Distillate[]>>} item id -> its distillates (items without any are left out)
 */
export async function distillatesOf(ids, uid, publishedOnly = false) {
	/** @type {Map<string, Distillate[]>} */
	const out = new Map();
	if (!ids.length) return out;
	/** @type {{ id: string, paragraphId: string | null, sectionId: string | null, body: string, userId: string | null, name: string | null, userName: string | null, publishedAt: Date | null, createdAt: Date }[]} */
	const rows = [];
	for (let k = 0; k < ids.length; k += CHUNK) {
		const some = ids.slice(k, k + CHUNK);
		rows.push(
			...(await db
				.select({ id: distillate.id, paragraphId: distillate.paragraphId, sectionId: distillate.sectionId, body: distillate.body, userId: distillate.userId, name: persona.name, userName: user.name, publishedAt: distillate.publishedAt, createdAt: distillate.createdAt })
				.from(distillate)
				.leftJoin(persona, eq(persona.id, distillate.personaId))
				.leftJoin(userPersona, and(eq(userPersona.personaId, persona.id), eq(userPersona.isSelf, true)))
				.leftJoin(user, eq(user.id, userPersona.userId))
				.where(or(inArray(distillate.paragraphId, some), inArray(distillate.sectionId, some)))
				.orderBy(asc(distillate.createdAt), asc(distillate.id)))
		);
	}
	if (!rows.length) return out;
	const open = rows.filter((r) => !r.publishedAt);
	const fixed = await publicComments([...new Set(open.flatMap((r) => (r.paragraphId ? [r.paragraphId] : [])))]);
	const sealedOnes = await sealedItems([...new Set(open.map((r) => /** @type {string} */ (r.paragraphId ?? r.sectionId)))]);
	for (const r of rows) {
		const item = /** @type {string} */ (r.paragraphId ?? r.sectionId);
		const published = !!r.publishedAt || fixed.has(item);
		if (publishedOnly && !published) continue;
		const sealed = !published && sealedOnes.has(item);
		const d = { id: r.id, body: r.body, author: r.userName || r.name || 'Anonymous', mine: !!uid && r.userId === uid, locked: published || sealed, sealed, createdAt: r.createdAt.toISOString() };
		out.set(item, [...(out.get(item) ?? []), d]);
	}
	return out;
}

/**
 * The distillates on a text's paragraphs and sections.
 * @param {string} textId
 * @param {App.Locals} locals
 * @returns {Promise<Record<string, Distillate[]> | null>} null when the requester can't read the text
 */
export async function listDistillates(textId, locals) {
	const uid = owner(locals);
	const s = await standing(uid, textId);
	if (!s?.content) return null;
	const items = await db.select({ p: textItem.paragraphId, s: textItem.sectionId }).from(textItem).where(eq(textItem.textId, textId));
	const ids = items.map((i) => /** @type {string} */ (i.p ?? i.s));
	return Object.fromEntries(await distillatesOf(ids, uid, wasPublished(s.row) && !s.author && !s.editor));
}

/**
 * The persona an author writes a text's distillates as: the first of their personae among its authors.
 * @param {string} uid
 * @param {string} textId
 * @param {Pick<typeof db, 'select'>} [conn]
 */
export async function authorPersonaOn(uid, textId, conn = db) {
	const [row] = await conn
		.select({ id: textAuthor.personaId })
		.from(textAuthor)
		.innerJoin(userPersona, and(eq(userPersona.personaId, textAuthor.personaId), eq(userPersona.userId, uid)))
		.where(eq(textAuthor.textId, textId))
		.orderBy(asc(textAuthor.position))
		.limit(1);
	return row?.id ?? null;
}

/** @typedef {{ ok: true, distillate: Distillate } | { ok: false, status: number, message: string }} Answer */

/**
 * Add a distillate to a paragraph or section of a text, by one of its authors.
 * @param {string} textId
 * @param {App.Locals} locals
 * @param {string} itemId the paragraph or section
 * @param {string} body
 * @returns {Promise<Answer>}
 */
export async function addDistillate(textId, locals, itemId, body) {
	const uid = owner(locals);
	const s = await standing(uid, textId);
	if (!uid || !s?.read) return { ok: false, status: 404, message: 'No such text' };
	if (!s.author) return { ok: false, status: 403, message: "Only the text's authors can distill it." };
	if (isPalimpsest(s.row)) return { ok: false, status: 403, message: 'A repressed text takes no new distillates.' };
	if (!UUID.test(itemId)) return { ok: false, status: 400, message: 'Choose a paragraph or section.' };
	const [item] = await db
		.select({ p: textItem.paragraphId, s: textItem.sectionId })
		.from(textItem)
		.where(and(eq(textItem.textId, textId), or(eq(textItem.paragraphId, itemId), eq(textItem.sectionId, itemId))))
		.limit(1);
	if (!item) return { ok: false, status: 400, message: "That isn't in this text." };
	if ((await sealedItems([itemId])).size) return { ok: false, status: 409, message: SEALED_DISTILLATE_MESSAGE };
	const kind = item.p ? 'paragraph' : 'section';
	const text = body.trim();
	if (!text) return { ok: false, status: 400, message: 'Write a distillate.' };
	const wrong = distillateProblem(text, kind, s.row.type === 'commentary' ? "A comment's" : undefined);
	if (wrong) return { ok: false, status: 400, message: wrong };
	const personaId = await authorPersonaOn(uid, textId);
	const [row] = await db
		.insert(distillate)
		.values({ ...(kind === 'paragraph' ? { paragraphId: itemId } : { sectionId: itemId }), body: text, personaId, userId: uid })
		.returning({ id: distillate.id });
	const added = (await distillatesOf([itemId], uid)).get(itemId)?.find((d) => d.id === row.id);
	return added ? { ok: true, distillate: added } : { ok: false, status: 500, message: 'Could not add the distillate.' };
}

/**
 * One of the requester's own distillates, if it may still change.
 * @param {App.Locals} locals
 * @param {string} id
 */
async function ownUnpublished(locals, id) {
	const uid = owner(locals);
	if (!uid || !UUID.test(id)) return /** @type {const} */ ({ ok: false, status: 404, message: 'No such distillate' });
	const [row] = await db.select().from(distillate).where(eq(distillate.id, id));
	if (!row || row.userId !== uid) return /** @type {const} */ ({ ok: false, status: 404, message: 'No such distillate' });
	const item = /** @type {string} */ (row.paragraphId ?? row.sectionId);
	if (row.publishedAt || (row.paragraphId && (await publicComments([row.paragraphId])).size)) return /** @type {const} */ ({ ok: false, status: 409, message: "A published distillate can't be changed or deleted." });
	if ((await sealedItems([item])).size) return /** @type {const} */ ({ ok: false, status: 409, message: SEALED_DISTILLATE_MESSAGE });
	return /** @type {const} */ ({ ok: true, row, item, uid });
}

/**
 * Change the words of one of the requester's distillates.
 * @param {App.Locals} locals
 * @param {string} id
 * @param {string} body
 * @returns {Promise<Answer>}
 */
export async function editDistillate(locals, id, body) {
	const own = await ownUnpublished(locals, id);
	if (!own.ok) return { ok: false, status: own.status, message: own.message };
	const text = body.trim();
	if (!text) return { ok: false, status: 400, message: 'Write a distillate, or delete it.' };
	const commented = own.row.paragraphId ? await db.execute(sql`select 1 from comment where body_paragraph_id = ${own.row.paragraphId} limit 1`) : [];
	const wrong = distillateProblem(text, own.row.paragraphId ? 'paragraph' : 'section', [...commented].length ? "A comment's" : undefined);
	if (wrong) return { ok: false, status: 400, message: wrong };
	await db.update(distillate).set({ body: text }).where(eq(distillate.id, id));
	const changed = (await distillatesOf([own.item], own.uid)).get(own.item)?.find((d) => d.id === id);
	return changed ? { ok: true, distillate: changed } : { ok: false, status: 404, message: 'No such distillate' };
}

/**
 * Delete one of the requester's distillates.
 * @param {App.Locals} locals
 * @param {string} id
 * @returns {Promise<{ ok: true } | { ok: false, status: number, message: string }>}
 */
export async function deleteDistillate(locals, id) {
	const own = await ownUnpublished(locals, id);
	if (!own.ok) return { ok: false, status: own.status, message: own.message };
	await db.delete(distillate).where(eq(distillate.id, id));
	return { ok: true };
}

/**
 * Publish distillates of a text, by one of its authors, once the text is published: those named, which must be on its
 * paragraphs and sections (for the distillate view, where they are chosen).
 * @param {string} textId
 * @param {App.Locals} locals
 * @param {unknown} ids distillate ids
 * @returns {Promise<{ ok: true, published: string[] } | { ok: false, status: number, message: string }>}
 */
export async function publishDistillates(textId, locals, ids) {
	const uid = owner(locals);
	const s = await standing(uid, textId);
	if (!uid || !s?.read) return { ok: false, status: 404, message: 'No such text' };
	if (!s.author) return { ok: false, status: 403, message: "Only the text's authors can publish its distillates." };
	if (s.row.type === 'commentary') return { ok: false, status: 400, message: "A comment's distillates are published with the comment." };
	if (!wasPublished(s.row) || isPalimpsest(s.row)) return { ok: false, status: 409, message: 'Distillates are published once their text is.' };
	if (!Array.isArray(ids) || !ids.length || ids.length > CHUNK || !ids.every((id) => typeof id === 'string' && UUID.test(id))) return { ok: false, status: 400, message: 'Choose distillates to publish.' };
	const published = await publishDistillatesOf(db, textId, [...new Set(/** @type {string[]} */ (ids))]);
	return { ok: true, published };
}
