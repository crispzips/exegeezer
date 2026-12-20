import { and, asc, eq, gt, ilike, inArray, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { bead, beadPrerequisite, beadVisit, linkage, linkageTag, paragraph, region, regionBead, tag, text_, textItem } from '#lib/server/db/schema.js';
import { UUID, readableBy, standing } from '#lib/server/access.js';
import { loadText, namedAuthors, withDetails } from '#lib/server/texts.js';
import { raiseVersion, raiseVersionsUsing } from '#lib/server/versions.js';
import { LIMITS } from '#lib/limits.js';
import { adjacent, isPlace, takesNewBead } from '#lib/tiling.js';
import { isRegionColor } from '#lib/regions.js';
import { isLock, unlockedFor, wouldLoop } from '#lib/locks.js';
import { unshrouded } from '#lib/fog.js';
import { isLocked, lockedMessage } from '#lib/textStatus.js';
import { CONFLICT_MESSAGE, bringingIn } from '#lib/licenses.js';
import { PARAGRAPH_CONSENT_MESSAGE, PARAGRAPH_LOCKED_MESSAGE, assignWriter, lockedAgainst, needConsentToDelete } from '#lib/server/paragraphs.js';

/**
 * Beadwork, a non-linear text (see db/schema.js and tiling.js). The rules kept here:
 * - a bead is a paragraph or a text bubble, alone at its place; there are no section bubbles
 * - the first bead goes in the middle; after it a bead may go at any empty place, detached or not
 * - a removed bead is gone, with its linkages. A text that a bubble stands for can't be deleted (holding.js): once
 *   recanted or burned, its bubble remains as a ghost, which says so and keeps its title, authors and publication date
 * - beads are neighbors when their tiles share a side, which needs no record
 * - a linkage gives a shared side a title, a description, tags and a direction, all optional: one to a side, only
 *   between neighbors. It is about their being neighbors, so moving or removing either bead breaks it
 * - a text bubble stands for a text in Exegeezer that whoever places it may read. It shows that text's title, authors
 *   and publication date, never its words. Whoever may not read that text is told nothing of it ("confidential")
 * - privacy is a matter of whole texts, so a paragraph bead is seen by whoever may read the beadwork
 * - a paragraph bead is written in the beadwork, or begins as a copy of one paragraph of a public linear text,
 *   bringing that text's imported details (its source and rights) with it. Nothing is copied from a private text, nor
 *   a private comment
 * - a bead may be locked (locks.js): a reader who hasn't visited all of its prerequisite beads sees it as `locked` (its place
 *   and nothing else) or, if it is hidden, not at all, nor any linkage to it; its authors and editors see every bead
 * - a beadwork may be foggy (fog.js): a reader sees only its initial beads, and those next to a bead they have read (with
 *   heavy fog, those linked to one); the rest are shrouded in fog (`shrouded`: their place and nothing else, as a locked
 *   bead is), and can't be read
 * - a region is a group of the beadwork's beads, with a title and a description, both optional, and a colour: one of the
 *   theme's accents, chosen or picked for it (regions.js). Regions don't nest, and needn't be contiguous. A bead may be
 *   in several, or none; it stays in them when moved, and leaves them when removed. A region may be empty
 */

/** @typedef {Parameters<Parameters<typeof db.transaction>[0]>[0]} Tx */
/**
 * @typedef {{ id: string, q: number, r: number } & (
 *   { kind: 'paragraph', paragraphId: string, text: string, title: string, description: string }
 *   | { kind: 'text', state: 'open' | 'recanted' | 'burned', textId: string, title: string, authors: string[], publishedAt: string | null, tessellation: string | null }
 *   | { kind: 'text', state: 'confidential' }
 *   | { kind: 'withheld' }
 *   | { kind: 'locked' }
 *   | { kind: 'shrouded' }
 * ) & { visited?: boolean, lock?: import('#lib/locks.js').Lock, requires?: string[], initial?: boolean }} Bead
 * @typedef {{ id: string, a: string, b: string, title: string, description: string, direction: string, tags: string[] }} Linkage
 * @typedef {{ id: string, title: string, description: string, color: string | null, beads: string[] }} Region
 */

export const DIRECTIONS = ['none', 'ab', 'ba', 'both'];
const MAX_BEADS = 2000;
const MAX_REGIONS = 100;
const CHOICES = 30;

/**
 * A beadwork's beads, linkages and regions as a user may see them. Says nothing about whether they may read the text: the
 * caller checks that, and says whether they may see what it says (a recanted or burned text's words are withheld, its
 * shape is not).
 * @param {string} textId
 * @param {string} uid
 * @param {boolean} content
 * @returns {Promise<{ beads: Bead[], linkages: Linkage[], regions: Region[] }>}
 */
export async function beadworkOf(textId, uid, content) {
	return gated(textId, uid, await everything(textId, uid, content));
}

/**
 * What a reader sees of a beadwork, given its locks and the beads they have visited. Authors and editors are shown
 * everything, with each bead's lock and prerequisites.
 * @param {string} textId @param {string} uid
 * @param {{ beads: Bead[], linkages: Linkage[], regions: Region[] }} whole
 * @returns {Promise<{ beads: Bead[], linkages: Linkage[], regions: Region[] }>}
 */
async function gated(textId, uid, whole) {
	const s = await standing(uid, textId);
	const inside = !!s && (s.author || s.editor);
	const marks = await db.select({ id: bead.id, lock: bead.lock, initial: bead.initial }).from(bead).where(eq(bead.textId, textId));
	const needs = await db
		.select({ id: beadPrerequisite.beadId, requires: beadPrerequisite.requiresBeadId })
		.from(beadPrerequisite)
		.innerJoin(bead, eq(bead.id, beadPrerequisite.beadId))
		.where(eq(bead.textId, textId));
	const lockables = marks.map((m) => ({ id: m.id, lock: /** @type {import('#lib/locks.js').Lock} */ (m.lock), requires: needs.filter((n) => n.id === m.id).map((n) => n.requires) }));
	const visits = uid
		? (await db.select({ id: beadVisit.beadId }).from(beadVisit).innerJoin(bead, eq(bead.id, beadVisit.beadId)).where(and(eq(beadVisit.userId, uid), eq(bead.textId, textId)))).map((v) => v.id)
		: [];
	const visited = new Set(visits);
	const by = new Map(lockables.map((l) => [l.id, l]));
	const initials = new Set(marks.filter((m) => m.initial).map((m) => m.id));
	if (inside) return { ...whole, beads: whole.beads.map((b) => ({ ...b, lock: by.get(b.id)?.lock ?? 'open', requires: by.get(b.id)?.requires ?? [], initial: initials.has(b.id), visited: visited.has(b.id) })) };
	const foggy = !!s && s.row.tessellation && s.row.fog !== 'none';
	if (!foggy && !lockables.some((l) => l.lock !== 'open')) return { ...whole, beads: whole.beads.map((b) => ({ ...b, visited: visited.has(b.id) })) };

	const open = unlockedFor(lockables, visits);
	const hidden = new Set(lockables.filter((l) => l.lock === 'hidden' && !open.has(l.id)).map((l) => l.id));
	/** the beads in the fog */
	const shrouded = new Set();
	if (foggy) {
		const clear = unshrouded(
			/** @type {import('#lib/tiling.js').Tessellation} */ (s.row.tessellation),
			/** @type {import('#lib/fog.js').Fog} */ (s.row.fog),
			whole.beads.map((b) => ({ id: b.id, q: b.q, r: b.r, initial: initials.has(b.id) })),
			whole.linkages,
			// (a visit counts only for a bead that was clear to them when they made it, which visitBead sees to)
			visits
		);
		for (const b of whole.beads) if (!clear.has(b.id) && !hidden.has(b.id)) shrouded.add(b.id);
		for (const id of shrouded) open.delete(id);
	}
	/** @type {Bead[]} */
	const beads = [];
	for (const b of whole.beads) {
		if (hidden.has(b.id)) continue;
		beads.push(open.has(b.id) ? { ...b, visited: visited.has(b.id) } : { id: b.id, q: b.q, r: b.r, kind: shrouded.has(b.id) ? 'shrouded' : 'locked' });
	}
	return {
		beads,
		linkages: whole.linkages
			.filter((l) => !hidden.has(l.a) && !hidden.has(l.b))
			.map((l) => (open.has(l.a) && open.has(l.b) ? l : { ...l, title: '', description: '', direction: 'none', tags: [] })),
		// (a locked bead is no part of a region the reader can see)
		regions: whole.regions.map((g) => ({ ...g, beads: g.beads.filter((id) => open.has(id)) }))
	};
}

/** @param {string} textId @param {string} uid @param {boolean} content @returns {Promise<{ beads: Bead[], linkages: Linkage[], regions: Region[] }>} */
async function everything(textId, uid, content) {
	const rows = await db
		.select({
			id: bead.id,
			q: bead.q,
			r: bead.r,
			paragraphId: bead.paragraphId,
			bubbledTextId: bead.bubbledTextId,
			body: paragraph.body,
			paragraphTitle: paragraph.title,
			description: paragraph.description
		})
		.from(bead)
		.leftJoin(paragraph, eq(paragraph.id, bead.paragraphId))
		.where(eq(bead.textId, textId))
		.orderBy(asc(bead.r), asc(bead.q));
	const links = await db.select().from(linkage).where(eq(linkage.textId, textId)).orderBy(asc(linkage.createdAt), asc(linkage.id));

	const regions = await db.select().from(region).where(eq(region.textId, textId)).orderBy(asc(region.createdAt), asc(region.id));
	const members = regions.length
		? await db
				.select({ regionId: regionBead.regionId, beadId: regionBead.beadId })
				.from(regionBead)
				.innerJoin(bead, eq(bead.id, regionBead.beadId))
				.where(inArray(regionBead.regionId, regions.map((g) => g.id)))
				// (in the order of the board, as the beads are)
				.orderBy(asc(bead.r), asc(bead.q))
		: [];
	/** @param {boolean} words @returns {Region[]} */
	const regionsAs = (words) =>
		regions.map((g) => ({
			id: g.id,
			title: words ? (g.title ?? '') : '',
			description: words ? (g.description ?? '') : '',
			color: g.color,
			beads: members.filter((m) => m.regionId === g.id).map((m) => m.beadId)
		}));

	if (!content) {
		return {
			beads: rows.map((b) => ({ id: b.id, q: b.q, r: b.r, kind: /** @type {const} */ ('withheld') })),
			linkages: links.map((l) => ({ id: l.id, a: l.beadA, b: l.beadB, title: '', description: '', direction: 'none', tags: [] })),
			regions: regionsAs(false)
		};
	}

	const wanted = /** @type {string[]} */ ([...new Set(rows.map((b) => b.bubbledTextId).filter(Boolean))]);
	// those of the bubbled texts this user may read: of the rest, nothing at all is sent
	const open = wanted.length
		? await db
				.select({ id: text_.id, title: text_.title, publishedAt: text_.publishedAt, tessellation: text_.tessellation, productionStatus: text_.productionStatus, repressedAuthors: text_.repressedAuthors })
				.from(text_)
				.where(and(inArray(text_.id, wanted), readableBy(uid)))
		: [];
	const texts = new Map(open.map((t) => [t.id, t]));
	const authors = await namedAuthors(open.map((t) => t.id));

	const tags = links.length
		? await db
				.selectDistinct({ id: linkageTag.linkageId, name: tag.name })
				.from(linkageTag)
				.innerJoin(tag, eq(tag.id, linkageTag.tagId))
				.where(inArray(linkageTag.linkageId, links.map((l) => l.id)))
				.orderBy(asc(tag.name))
		: [];

	return {
		beads: rows.map((b) => {
			const at = { id: b.id, q: b.q, r: b.r };
			if (b.paragraphId) return { ...at, kind: /** @type {const} */ ('paragraph'), paragraphId: b.paragraphId, text: b.body ?? '', title: b.paragraphTitle ?? '', description: b.description ?? '' };
			const t = texts.get(/** @type {string} */ (b.bubbledTextId));
			if (!t) return { ...at, kind: /** @type {const} */ ('text'), state: /** @type {const} */ ('confidential') };
			return {
				...at,
				kind: /** @type {const} */ ('text'),
				// (a recanted or burned text's bubble is a ghost: it says which, and keeps what it showed)
				state: t.productionStatus === 'recanted' || t.productionStatus === 'burned' ? t.productionStatus : /** @type {const} */ ('open'),
				textId: t.id,
				title: t.title,
				authors: /** @type {string[] | null} */ (t.repressedAuthors) ?? authors.get(t.id)?.map((a) => a.name) ?? [],
				publishedAt: t.publishedAt?.toISOString() ?? null,
				tessellation: t.tessellation
			};
		}),
		linkages: links.map((l) => ({
			id: l.id,
			a: l.beadA,
			b: l.beadB,
			title: l.title ?? '',
			description: l.description ?? '',
			direction: l.direction,
			tags: tags.filter((t) => t.id === l.id).map((t) => t.name)
		})),
		regions: regionsAs(true)
	};
}

/**
 * The texts the requester could make a text bubble of: those they may read, other than the beadwork itself, whose
 * title has what is typed in it, most recently changed first. With `linear`, those a paragraph could be taken from:
 * the public linear ones, burned ones apart.
 * @param {App.Locals} locals
 * @param {string} except the beadwork
 * @param {string} query
 * @param {boolean} [linear]
 */
export async function bubbleChoices(locals, except, query, linear = false) {
	const uid = locals.user?.id;
	if (!uid) return [];
	const q = query.trim().slice(0, 200).replace(/[\\%_]/g, '\\$&');
	const rows = await db
		.select({ id: text_.id, title: text_.title, type: text_.type, publishedAt: text_.publishedAt, tessellation: text_.tessellation })
		.from(text_)
		.where(and(
			readableBy(uid),
			UUID.test(except) ? ne(text_.id, except) : undefined,
			q ? ilike(text_.title, `%${q}%`) : undefined,
			linear ? and(isNull(text_.tessellation), eq(text_.visibility, 'public'), ne(text_.productionStatus, 'burned')) : undefined
		))
		.orderBy(sql`${text_.updatedAt} desc`)
		.limit(CHOICES);
	const authors = await namedAuthors(rows.map((r) => r.id));
	return rows.map((r) => ({ ...r, publishedAt: r.publishedAt?.toISOString() ?? null, authors: authors.get(r.id)?.map((a) => a.name) ?? [] }));
}

/** @typedef {{ ok: false, status: number, message: string }} Refusal */
/** @param {number} status @param {string} message @returns {Refusal} */
const refuse = (status, message) => ({ ok: false, status, message });

/**
 * Change a beadwork: for its authors and editors, while it is open to change. `change` runs with the text's row held,
 * so no other change comes between its checks and its writes, and refuses by returning why. Answers with the beadwork
 * as it then is.
 * @param {string} textId
 * @param {App.Locals} locals
 * @param {(tx: Tx, row: typeof text_.$inferSelect & { tessellation: import('#lib/tiling.js').Tessellation }, uid: string) => Promise<Refusal | void>} change
 * @returns {Promise<Refusal | { ok: true, version: number, beads: Bead[], linkages: Linkage[], regions: Region[] }>}
 */
async function changing(textId, locals, change) {
	const uid = locals.user?.id;
	const s = await standing(uid, textId);
	if (!uid || !s || !(s.author || s.editor) || !s.row.tessellation) return refuse(404, 'No such text');
	const done = await db.transaction(async (tx) => {
		const [row] = await tx.select().from(text_).where(eq(text_.id, textId)).for('update');
		if (!row) return refuse(404, 'No such text');
		if (isLocked(row)) return refuse(409, lockedMessage(row));
		const refused = await change(tx, /** @type {any} */ (row), uid);
		if (refused) return refused;
		const version = await raiseVersion(tx, textId);
		await tx.update(text_).set({ updatedAt: new Date() }).where(eq(text_.id, textId));
		return { ok: /** @type {const} */ (true), version };
	});
	return done.ok ? { ...done, ...(await beadworkOf(textId, uid, true)) } : done;
}

/** @param {Tx} tx @param {string} textId @param {string} beadId */
async function beadOn(tx, textId, beadId) {
	if (!UUID.test(beadId)) return null;
	const [row] = await tx.select().from(bead).where(and(eq(bead.textId, textId), eq(bead.id, beadId)));
	return row ?? null;
}

/** @param {Tx} tx @param {string} textId @param {number} q @param {number} r */
async function taken(tx, textId, q, r) {
	const [row] = await tx.select({ id: bead.id }).from(bead).where(and(eq(bead.textId, textId), eq(bead.q, q), eq(bead.r, r)));
	return !!row;
}

const TAKEN = 'There is a bead there already.';
const NO_BEAD = 'That bead is no longer there.';

/**
 * One paragraph of a public linear text, as the requester may see it, with the text's imported details.
 * @param {App.Locals} locals
 * @param {unknown} from `{ textId, paragraphId }`
 */
async function paragraphFrom(locals, from) {
	const { textId, paragraphId } = /** @type {Record<string, unknown>} */ (from ?? {});
	if (typeof textId !== 'string' || typeof paragraphId !== 'string' || !UUID.test(textId)) return null;
	const s = await standing(locals.user?.id, textId);
	if (!s?.content || s.row.visibility !== 'public' || s.row.productionStatus === 'burned') return null;
	const text = await loadText(textId, locals);
	const item = text?.items.find((i) => i.id === paragraphId && i.level === 0);
	if (!text || !item) return null;
	if (s.row.type === 'commentary') {
		const [open] = await db.select({ id: paragraph.id }).from(paragraph).where(and(eq(paragraph.id, paragraphId), eq(paragraph.public, true)));
		if (!open) return null;
	}
	return { item, details: text.importedDetails };
}

/**
 * Put a new bead at an empty place (the first in the middle): an empty paragraph; given `from`, a copy of a paragraph
 * of another text; or, given `textId`, a text bubble.
 * @param {string} textId the beadwork
 * @param {App.Locals} locals
 * @param {{ q: unknown, r: unknown, textId?: unknown, from?: unknown }} wanted
 */
export async function addBead(textId, locals, { q, r, textId: bubbled, from }) {
	// (read first: only what the requester may see is copied)
	const source = from === undefined ? null : await paragraphFrom(locals, from);
	if (from !== undefined && (!source || bubbled !== undefined)) return refuse(404, "That paragraph can't be loaded.");
	return changing(textId, locals, async (tx, row, uid) => {
		if (!isPlace(q, r)) return refuse(400, 'There is no such place.');
		const [x, y] = /** @type {number[]} */ ([q, r]);
		if (await taken(tx, textId, x, y)) return refuse(409, TAKEN);
		const [{ n }] = await tx.select({ n: sql`count(*)::int`.mapWith(Number) }).from(bead).where(eq(bead.textId, textId));
		if (n >= MAX_BEADS) return refuse(409, `A text holds at most ${MAX_BEADS.toLocaleString('en-US')} beads.`);
		if (!takesNewBead(n, { q: x, r: y })) return refuse(409, 'The first bead goes in the middle.');
		if (source && bringingIn(/** @type {Record<string, string>[] | null} */ (row.importedDetails), source.details).conflict) return refuse(409, CONFLICT_MESSAGE);
		if (bubbled !== undefined) {
			if (typeof bubbled !== 'string' || !UUID.test(bubbled)) return refuse(400, 'Choose a text.');
			if (bubbled === textId) return refuse(400, "A text can't hold a bubble of itself.");
			if (!(await standing(uid, bubbled))?.read) return refuse(404, 'No such text');
			await tx.insert(bead).values({ textId, q: x, r: y, bubbledTextId: bubbled });
		} else {
			// the words are listed with the text's content, as any text's are
			const [{ next }] = await tx.select({ next: sql`coalesce(max(${textItem.position}) + 1, 0)`.mapWith(Number) }).from(textItem).where(eq(textItem.textId, textId));
			const words = source?.item;
			const [para] = await tx.insert(paragraph).values({ body: words?.text ?? '', title: words?.title ?? null, description: words?.description ?? null }).returning({ id: paragraph.id });
			const details = source ? withDetails(row.importedDetails, source.details) : null;
			if (details) await tx.update(text_).set({ importedDetails: details }).where(eq(text_.id, textId));
			await tx.insert(textItem).values({ textId, position: next, paragraphId: para.id });
			await assignWriter(tx, uid, textId, [para.id]);
			await tx.insert(bead).values({ textId, q: x, r: y, paragraphId: para.id });
		}
	});
}

/**
 * Move a bead to an empty place. Its linkages break: they were about the neighbors it had.
 * @param {string} textId @param {App.Locals} locals @param {string} beadId @param {{ q: unknown, r: unknown }} to
 */
export function moveBead(textId, locals, beadId, { q, r }) {
	return changing(textId, locals, async (tx) => {
		const had = await beadOn(tx, textId, beadId);
		if (!had) return refuse(404, NO_BEAD);
		if (!isPlace(q, r)) return refuse(400, 'There is no such place.');
		const [x, y] = /** @type {number[]} */ ([q, r]);
		if (had.q === x && had.r === y) return;
		if (await taken(tx, textId, x, y)) return refuse(409, TAKEN);
		await tx.delete(linkage).where(or(eq(linkage.beadA, beadId), eq(linkage.beadB, beadId)));
		await tx.update(bead).set({ q: x, r: y }).where(eq(bead.id, beadId));
	});
}

/**
 * Change a paragraph bead's words: any of its `text`, `title` and `description`.
 * @param {string} textId @param {App.Locals} locals @param {string} beadId @param {Record<string, unknown>} next
 */
export function editBead(textId, locals, beadId, next) {
	return changing(textId, locals, async (tx, _row, uid) => {
		const had = await beadOn(tx, textId, beadId);
		if (!had?.paragraphId) return refuse(404, NO_BEAD);
		/** @type {{ body?: string, title?: string | null, description?: string | null }} */
		const set = {};
		for (const [key, column, max, name] of /** @type {const} */ ([
			['text', 'body', LIMITS.paragraph, 'paragraph'],
			['title', 'title', LIMITS.paragraphTitle, 'title'],
			['description', 'description', LIMITS.paragraphDescription, 'description']
		])) {
			const value = next[key];
			if (typeof value !== 'string') continue;
			const words = value.replace(/\r\n/g, '\n').trim();
			if (words.length > max) return refuse(400, `The ${name} is too long: it can be at most ${max.toLocaleString('en-US')} characters.`);
			if (column === 'body') set.body = words;
			else set[column] = words || null;
		}
		if (!Object.keys(set).length) return;
		if ((await lockedAgainst(tx, uid, [had.paragraphId])).length) return refuse(409, PARAGRAPH_LOCKED_MESSAGE);
		// words that a text whose words can't change has taken up stay as they are
		const [fast] = await tx
			.select({ id: text_.id })
			.from(textItem)
			.innerJoin(text_, eq(text_.id, textItem.textId))
			.where(and(eq(textItem.paragraphId, had.paragraphId), ne(text_.id, textId), or(inArray(text_.productionStatus, ['sealed', 'recanted', 'burned']), and(eq(text_.visibility, 'public'), eq(text_.productionStatus, 'published')))))
			.limit(1);
		if (fast) return refuse(409, "These words are also in a text that can't be changed.");
		await raiseVersionsUsing(tx, textItem.paragraphId, [had.paragraphId], textId);
		await tx.update(paragraph).set(set).where(eq(paragraph.id, had.paragraphId));
	});
}

const MAX_PREREQUISITES = 20;

/**
 * Lock a bead or open it, and say which beads it needs visited: `lock` ('open', 'visible' or 'hidden') and `requires`
 * (the ids of other beads of this beadwork), either or both. Opening a bead clears its prerequisites. A bead can't need
 * itself, directly or through the beads it needs.
 * @param {string} textId @param {App.Locals} locals @param {string} beadId @param {{ lock?: unknown, requires?: unknown }} next
 */
export function lockBead(textId, locals, beadId, { lock, requires }) {
	return changing(textId, locals, async (tx) => {
		const had = await beadOn(tx, textId, beadId);
		if (!had) return refuse(404, NO_BEAD);
		if (lock !== undefined && !isLock(lock)) return refuse(400, 'A bead is open, or locked and visible or hidden.');
		/** @type {string[] | undefined} */
		let wanted;
		if (requires !== undefined) {
			if (!Array.isArray(requires) || requires.some((id) => typeof id !== 'string' || !UUID.test(id))) return refuse(400, 'Choose beads that must be visited first.');
			wanted = [...new Set(/** @type {string[]} */ (requires))];
			if (wanted.length > MAX_PREREQUISITES) return refuse(400, `A bead can need at most ${MAX_PREREQUISITES} others.`);
			if (wanted.includes(beadId)) return refuse(400, "A bead can't need itself.");
			const found = wanted.length ? await tx.select({ id: bead.id }).from(bead).where(and(eq(bead.textId, textId), inArray(bead.id, wanted))) : [];
			if (found.length !== wanted.length) return refuse(404, NO_BEAD);
		}
		const now = /** @type {import('#lib/locks.js').Lock} */ (lock ?? had.lock);
		if (now === 'open') wanted = [];
		if (wanted) {
			const all = await tx
				.select({ id: beadPrerequisite.beadId, requires: beadPrerequisite.requiresBeadId })
				.from(beadPrerequisite)
				.innerJoin(bead, eq(bead.id, beadPrerequisite.beadId))
				.where(eq(bead.textId, textId));
			/** @type {Map<string, string[]>} */
			const map = new Map();
			for (const n of all) map.set(n.id, [...(map.get(n.id) ?? []), n.requires]);
			if (wouldLoop(map, beadId, wanted)) return refuse(409, "A bead can't need a bead that needs it.");
			await tx.delete(beadPrerequisite).where(eq(beadPrerequisite.beadId, beadId));
			if (wanted.length) await tx.insert(beadPrerequisite).values(wanted.map((requiresBeadId) => ({ beadId, requiresBeadId })));
		}
		if (now !== had.lock) await tx.update(bead).set({ lock: now }).where(eq(bead.id, beadId));
	});
}

/**
 * A reader visits a bead (reads that part of the story), which is what unlocks the beads that need it. Only a bead that
 * is unlocked for them can be visited. Makes no change to the beadwork itself. Answers with the beadwork as they now see it.
 * @param {string} textId @param {App.Locals} locals @param {string} beadId
 */
export async function visitBead(textId, locals, beadId) {
	const uid = locals.user?.id;
	const s = await standing(uid, textId);
	if (!uid || !s || !s.content || !s.row.tessellation || !UUID.test(beadId)) return refuse(404, 'No such text');
	const seen = await beadworkOf(textId, uid, true);
	const mine = seen.beads.find((b) => b.id === beadId);
	if (!mine) return refuse(404, NO_BEAD);
	if (mine.kind === 'locked') return refuse(403, 'That bead is still locked.');
	if (mine.kind === 'shrouded') return refuse(403, 'That bead is still in the fog.');
	await db.insert(beadVisit).values({ userId: uid, beadId }).onConflictDoNothing();
	return { ok: /** @type {const} */ (true), ...(await beadworkOf(textId, uid, true)) };
}

/**
 * Take a reader's reading progress in a text back to nothing: their bead visits go, so the beads that were unlocked by them
 * lock again and the fog closes in again. Only the reader's own progress is touched, never the beadwork. A text with no
 * beads (a stringed one) keeps no progress yet, so there is nothing to do. Answers with the beadwork as they now see it.
 * @param {string} textId @param {App.Locals} locals
 */
export async function revertProgress(textId, locals) {
	const uid = locals.user?.id;
	const s = await standing(uid, textId);
	if (!uid || !s || !s.read) return refuse(404, 'No such text');
	if (s.row.tessellation) await db.delete(beadVisit).where(and(eq(beadVisit.userId, uid), inArray(beadVisit.beadId, db.select({ id: bead.id }).from(bead).where(eq(bead.textId, textId)))));
	return { ok: /** @type {const} */ (true), ...(await beadworkOf(textId, uid, s.content)) };
}

/** Remove a bead, with its linkages; a paragraph bead's words go too, unless another text uses them.
 * @param {string} textId @param {App.Locals} locals @param {string} beadId */
export function removeBead(textId, locals, beadId) {
	return changing(textId, locals, async (tx, _row, uid) => {
		const had = await beadOn(tx, textId, beadId);
		if (!had) return refuse(404, NO_BEAD);
		if (had.paragraphId) {
			if ((await lockedAgainst(tx, uid, [had.paragraphId])).length) return refuse(409, PARAGRAPH_LOCKED_MESSAGE);
			if ((await needConsentToDelete(tx, uid, textId, [had.paragraphId])).length) return refuse(409, PARAGRAPH_CONSENT_MESSAGE);
		}
		await tx.delete(bead).where(eq(bead.id, beadId));
		if (!had.paragraphId) return;
		const here = eq(textItem.textId, textId);
		const [gone] = await tx.delete(textItem).where(and(here, eq(textItem.paragraphId, had.paragraphId))).returning({ position: textItem.position });
		if (gone) {
			// close the gap, so positions stay 0, 1, 2… (by way of negative numbers: no two rows may share one, even midway)
			await tx.update(textItem).set({ position: sql`-${textItem.position}` }).where(and(here, gt(textItem.position, gone.position)));
			await tx.update(textItem).set({ position: sql`-${textItem.position} - 1` }).where(and(here, lt(textItem.position, 0)));
		}
		await tx.delete(paragraph).where(and(eq(paragraph.id, had.paragraphId), sql`not exists (select 1 from text_item i where i.paragraph_id = ${had.paragraphId})`));
	});
}

/**
 * Link two neighboring beads in the direction given (none unless said), to be given its title and the rest. If they are
 * linked already, that linkage stands as it is.
 * @param {string} textId @param {App.Locals} locals @param {unknown} one @param {unknown} other
 * @param {unknown} [direction] told from `one`: 'ab' runs from `one` to `other`
 */
export function addLinkage(textId, locals, one, other, direction = 'none') {
	return changing(textId, locals, async (tx, row) => {
		if (typeof one !== 'string' || typeof other !== 'string' || one === other) return refuse(400, 'Choose two beads.');
		if (!DIRECTIONS.includes(/** @type {string} */ (direction))) return refuse(400, 'Choose a direction.');
		const [a, b] = [one.toLowerCase(), other.toLowerCase()].sort();
		// kept as told from the bead whose id sorts first
		const way = /** @type {string} */ (direction);
		const kept = a === one.toLowerCase() ? way : ({ ab: 'ba', ba: 'ab' }[way] ?? way);
		const first = await beadOn(tx, textId, a);
		const second = await beadOn(tx, textId, b);
		if (!first || !second) return refuse(404, NO_BEAD);
		if (!adjacent(row.tessellation, first, second)) return refuse(400, 'Only beads that share a side can be linked.');
		await tx.insert(linkage).values({ textId, beadA: a, beadB: b, direction: kept }).onConflictDoNothing();
	});
}

/**
 * Change a linkage: any of its `title`, `description` and `direction`. (Its tags go by the tag routes.)
 * @param {string} textId @param {App.Locals} locals @param {string} linkageId @param {Record<string, unknown>} next
 */
export function editLinkage(textId, locals, linkageId, next) {
	return changing(textId, locals, async (tx) => {
		/** @type {{ title?: string | null, description?: string | null, direction?: string }} */
		const set = {};
		for (const [key, max] of /** @type {const} */ ([['title', LIMITS.linkageTitle], ['description', LIMITS.linkageDescription]])) {
			const value = next[key];
			if (typeof value !== 'string') continue;
			const words = value.replace(/\r\n/g, '\n').trim();
			if (words.length > max) return refuse(400, `The ${key} is too long: it can be at most ${max.toLocaleString('en-US')} characters.`);
			set[key] = words || null;
		}
		if (next.direction !== undefined) {
			if (!DIRECTIONS.includes(/** @type {string} */ (next.direction))) return refuse(400, 'Choose a direction.');
			set.direction = /** @type {string} */ (next.direction);
		}
		if (!UUID.test(linkageId)) return refuse(404, 'No such linkage');
		const mine = and(eq(linkage.textId, textId), eq(linkage.id, linkageId));
		const rows = Object.keys(set).length ? await tx.update(linkage).set(set).where(mine).returning({ id: linkage.id }) : await tx.select({ id: linkage.id }).from(linkage).where(mine);
		if (!rows.length) return refuse(404, 'No such linkage');
	});
}

/** @param {string} textId @param {App.Locals} locals @param {string} linkageId */
export function removeLinkage(textId, locals, linkageId) {
	return changing(textId, locals, async (tx) => {
		if (!UUID.test(linkageId)) return refuse(404, 'No such linkage');
		await tx.delete(linkage).where(and(eq(linkage.textId, textId), eq(linkage.id, linkageId)));
	});
}

const NO_REGION = 'That region is no longer there.';

/**
 * What is asked of a region's title, description and colour, ready to keep.
 * @param {Record<string, unknown>} next
 * @returns {Refusal | { set: { title?: string | null, description?: string | null, color?: string | null } }}
 */
function regionSet(next) {
	/** @type {{ title?: string | null, description?: string | null, color?: string | null }} */
	const set = {};
	for (const [key, max] of /** @type {const} */ ([['title', LIMITS.regionTitle], ['description', LIMITS.regionDescription]])) {
		const value = next[key];
		if (typeof value !== 'string') continue;
		const words = value.replace(/\r\n/g, '\n').trim();
		if (words.length > max) return refuse(400, `The ${key} is too long: it can be at most ${max.toLocaleString('en-US')} characters.`);
		set[key] = words || null;
	}
	if (next.color !== undefined) {
		if (next.color !== null && !isRegionColor(next.color)) return refuse(400, 'Choose a colour.');
		set.color = /** @type {string | null} */ (next.color);
	}
	return { set };
}

/**
 * The ids asked for, once each, if every one is a bead of this beadwork; null if not.
 * @param {Tx} tx @param {string} textId @param {unknown} ids
 */
async function beadsOn(tx, textId, ids) {
	if (ids === undefined) return [];
	if (!Array.isArray(ids) || ids.length > MAX_BEADS || !ids.every((id) => typeof id === 'string' && UUID.test(id))) return null;
	const wanted = [...new Set(ids.map((id) => /** @type {string} */ (id).toLowerCase()))];
	if (!wanted.length) return [];
	const rows = await tx.select({ id: bead.id }).from(bead).where(and(eq(bead.textId, textId), inArray(bead.id, wanted)));
	return rows.length === wanted.length ? wanted : null;
}

/** @param {Tx} tx @param {string} regionId @param {string[]} beadIds */
async function putIn(tx, regionId, beadIds) {
	if (beadIds.length) await tx.insert(regionBead).values(beadIds.map((beadId) => ({ regionId, beadId }))).onConflictDoNothing();
}

/**
 * A new region: any of its `title`, `description` and `color` (null or unsaid: one is picked), and the `beads` in it.
 * @param {string} textId @param {App.Locals} locals @param {Record<string, unknown>} wanted
 */
export function addRegion(textId, locals, wanted) {
	return changing(textId, locals, async (tx) => {
		const words = regionSet(wanted);
		if ('message' in words) return words;
		const beads = await beadsOn(tx, textId, wanted.beads);
		if (!beads) return refuse(404, NO_BEAD);
		const [{ n }] = await tx.select({ n: sql`count(*)::int`.mapWith(Number) }).from(region).where(eq(region.textId, textId));
		if (n >= MAX_REGIONS) return refuse(409, `A text holds at most ${MAX_REGIONS} regions.`);
		// (timed as it is made, not as its transaction began, which could put it before one made while it waited)
		const [made] = await tx.insert(region).values({ ...words.set, textId, createdAt: sql`clock_timestamp()` }).returning({ id: region.id });
		await putIn(tx, made.id, beads);
	});
}

/**
 * Change a region: any of its `title`, `description` and `color`; `add` puts beads in it and `remove` takes them out.
 * @param {string} textId @param {App.Locals} locals @param {string} regionId @param {Record<string, unknown>} next
 */
export function editRegion(textId, locals, regionId, next) {
	return changing(textId, locals, async (tx) => {
		const words = regionSet(next);
		if ('message' in words) return words;
		if (!UUID.test(regionId)) return refuse(404, NO_REGION);
		const [had] = await tx.select({ id: region.id }).from(region).where(and(eq(region.textId, textId), eq(region.id, regionId)));
		if (!had) return refuse(404, NO_REGION);
		const add = await beadsOn(tx, textId, next.add);
		const remove = await beadsOn(tx, textId, next.remove);
		if (!add || !remove) return refuse(404, NO_BEAD);
		if (Object.keys(words.set).length) await tx.update(region).set(words.set).where(eq(region.id, had.id));
		if (remove.length) await tx.delete(regionBead).where(and(eq(regionBead.regionId, had.id), inArray(regionBead.beadId, remove)));
		await putIn(tx, had.id, add);
	});
}

/** Take away a region; its beads stay. @param {string} textId @param {App.Locals} locals @param {string} regionId */
export function removeRegion(textId, locals, regionId) {
	return changing(textId, locals, async (tx) => {
		if (!UUID.test(regionId)) return refuse(404, NO_REGION);
		await tx.delete(region).where(and(eq(region.textId, textId), eq(region.id, regionId)));
	});
}

/**
 * Give a fork of a beadwork its beads (locked as they were, with their prerequisites), linkages and regions. No visits are copied. Its paragraphs have been copied already: `paragraphs` says which
 * of the fork's stands for each of the original's. Tags aren't copied.
 * @param {Tx} tx @param {string} from @param {string} to @param {Map<string, string>} paragraphs
 */
export async function copyBeadwork(tx, from, to, paragraphs) {
	const ids = new Map();
	for (const b of await tx.select().from(bead).where(eq(bead.textId, from))) {
		const paragraphId = b.paragraphId ? paragraphs.get(b.paragraphId) : null;
		// (a fork bubbled in its original would stand for itself)
		if ((b.paragraphId && !paragraphId) || b.bubbledTextId === to) continue;
		const id = crypto.randomUUID();
		ids.set(b.id, id);
		await tx.insert(bead).values({ id, textId: to, q: b.q, r: b.r, paragraphId, bubbledTextId: b.bubbledTextId, lock: b.lock, initial: b.initial });
	}
	for (const n of await tx.select({ id: beadPrerequisite.beadId, requires: beadPrerequisite.requiresBeadId }).from(beadPrerequisite).innerJoin(bead, eq(bead.id, beadPrerequisite.beadId)).where(eq(bead.textId, from))) {
		const one = ids.get(n.id);
		const needed = ids.get(n.requires);
		if (one && needed) await tx.insert(beadPrerequisite).values({ beadId: one, requiresBeadId: needed });
	}
	for (const l of await tx.select().from(linkage).where(eq(linkage.textId, from))) {
		const one = ids.get(l.beadA);
		const other = ids.get(l.beadB);
		if (!one || !other) continue;
		// the new ids may sort the other way round, and the direction is told from the first
		const swapped = one > other;
		const direction = swapped && l.direction === 'ab' ? 'ba' : swapped && l.direction === 'ba' ? 'ab' : l.direction;
		await tx.insert(linkage).values({ textId: to, beadA: swapped ? other : one, beadB: swapped ? one : other, title: l.title, description: l.description, direction });
	}
	for (const g of await tx.select().from(region).where(eq(region.textId, from)).orderBy(asc(region.createdAt), asc(region.id))) {
		const members = await tx.select({ beadId: regionBead.beadId }).from(regionBead).where(eq(regionBead.regionId, g.id));
		const [made] = await tx.insert(region).values({ textId: to, title: g.title, description: g.description, color: g.color, createdAt: g.createdAt }).returning({ id: region.id });
		await putIn(tx, made.id, members.flatMap((m) => ids.get(m.beadId) ?? []));
	}
}

/** Take away all of a beadwork's beads, and so its linkages, and its regions (the beads' words are the caller's to see
 * to). @param {Tx} tx @param {string} textId */
export async function wipeBeadwork(tx, textId) {
	await tx.delete(bead).where(eq(bead.textId, textId));
	await tx.delete(region).where(eq(region.textId, textId));
}

/**
 * Burning a beadwork: its text bubbles are removed, with their linkages, and what the other linkages and the regions
 * say is erased. (Its paragraphs are burned with any text's: those beads keep their places, and their regions.)
 * @param {Tx} tx @param {string} textId
 */
export async function burnBeadwork(tx, textId) {
	await tx.delete(bead).where(and(eq(bead.textId, textId), isNotNull(bead.bubbledTextId)));
	await tx.delete(linkageTag).where(sql`${linkageTag.linkageId} in (select id from linkage where text_id = ${textId})`);
	await tx.update(linkage).set({ title: null, description: null, direction: 'none' }).where(eq(linkage.textId, textId));
	await tx.update(region).set({ title: null, description: null }).where(eq(region.textId, textId));
}
