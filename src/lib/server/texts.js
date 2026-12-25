import { and, asc, count, desc, eq, gt, inArray, isNull, lt, ne, notExists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '#lib/server/db/index.js';
import { PRE_IMPORT, PUBLIC_MEMORY_MESSAGE, VISIBILITIES, commentaryTitle, isLocked, isPalimpsest, isPermanent, isPublication, isSealed } from '#lib/textStatus.js';
import { defaultPersonaId, selfPersonaId } from '#lib/server/personae.js';
import { authors as importAuthors, authorityPersonae, exegeezerId, fromOpenSources, holdsImport, originalCredits, storedCopy } from '#lib/server/exegeezer.js';
import { isWebAddress } from '#lib/utilities/webAddress.js';
import { LIMITS } from '#lib/limits.js';
import { ORIGINAL_ROLES } from '#lib/originalRoles.js';
import { isSectionType } from '#lib/utilities/sectionTypes.js';
import { distillateProblem } from '#lib/distillate.js';
import { authorPersonaOn, distillatesOf } from '#lib/server/distillates.js';
import { CREDITED, ownedBy } from '#lib/server/ownership.js';
import { editedBy, standing } from '#lib/server/access.js';
import { lockedParagraphs, syncCommentary } from '#lib/server/commentaries.js';
import { raiseVersion, raiseVersionsUsing } from '#lib/server/versions.js';
import { applyChanges } from '#lib/utilities/itemChanges.js';
import { beadworkOf, copyBeadwork } from '#lib/server/beadwork.js';
import { isHeld } from '#lib/server/holding.js';
import { PARAGRAPH_CONSENT_MESSAGE, assignWriter, locksOf, lockedAgainst, needConsentToDelete } from '#lib/server/paragraphs.js';
import { destroyText } from '#lib/server/repression.js';
import { castOf, dropUnused, makeCast } from '#lib/server/playCast.js';
import { sectionTagNames, setSectionTags } from '#lib/server/tags.js';
import { CONFLICT_MESSAGE, bringingIn } from '#lib/licenses.js';
import { character, characterText, comment, commentParagraph, distillate as distillateTable, paragraph, persona, renunciation, section, text_, textAuthor, textCredit, textEditor, textFork, textItem, textRead, textShare, user, userPersona } from '#lib/server/db/schema.js';

/**
 * What the app works with: the text as one ordered list. An item with `level` 0 is a
 * paragraph; a level of 1-6 is a section header (`text` is "## Title").
 * Paragraphs may also carry an optional `title` and `description`; a section's `description` is its essence, and its `tags` are the
 * names of its tags.
 * @typedef {{ id: string, text: string, level: number, frontmatter?: boolean, backmatter?: boolean, sectionType?: string, characterId?: string, title?: string, description?: string, tags?: string[] }} Item
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHUNK = 5000; // rows per insert (Postgres allows 65535 parameters per statement)
const COMMENT_TOO_LONG = `A comment can be at most ${LIMITS.comment.toLocaleString('en-US')} characters.`;

/** @typedef {Parameters<Parameters<typeof db.transaction>[0]>[0]} Tx */

/**
 * Check and normalise a list of items sent by the client.
 * @param {unknown} raw
 * @returns {Item[] | null} null when the input is malformed
 */
export function parseItems(raw) {
	if (!Array.isArray(raw)) return null;
	const seen = new Set();
	/** @type {Item[]} */
	const items = [];
	for (const it of raw) {
		if (!it || typeof it !== 'object') return null;
		const { id, text, level, frontmatter, backmatter, sectionType, characterId, title, description, tags } = /** @type {Record<string, unknown>} */ (it);
		if (typeof id !== 'string' || !UUID.test(id) || seen.has(id)) return null;
		if (typeof text !== 'string' || !Number.isInteger(level) || /** @type {number} */ (level) < 0 || /** @type {number} */ (level) > 6) return null;
		seen.add(id);
		if ((title !== undefined && typeof title !== 'string') || (description !== undefined && typeof description !== 'string')) return null;
		if (tags !== undefined && (!Array.isArray(tags) || tags.length > 50 || tags.some((t) => typeof t !== 'string'))) return null;
		if (characterId !== undefined && (typeof characterId !== 'string' || !UUID.test(characterId))) return null;
		items.push({
			id,
			text,
			level: /** @type {number} */ (level),
			frontmatter: frontmatter === true,
			backmatter: backmatter === true,
			// only sections have a type (a known one)
			...(/** @type {number} */ (level) > 0 && isSectionType(sectionType) ? { sectionType } : {}),
			// only paragraphs have a voice: the character who speaks it (at most one)
			...(level === 0 && characterId ? { characterId: /** @type {string} */ (characterId) } : {}),
			// only paragraphs have them; empty means none
			...(level === 0 && title ? { title: /** @type {string} */ (title) } : {}),
			// (a section's description is its essence)
			...(description ? { description: /** @type {string} */ (description) } : {}),
			// only sections have tags: the names of them
			...(/** @type {number} */ (level) > 0 && Array.isArray(tags) && tags.length ? { tags: [.../** @type {string[]} */ (tags)].map((t) => t.slice(0, 200)) } : {})
		});
	}
	return items;
}

/**
 * Why a list of items (from parseItems) is more than may be saved, if it is. Only saving asks: content already stored
 * is read as it is.
 * @param {Item[]} items
 * @returns {string | null}
 */
export function tooLong(items) {
	for (const [i, it] of items.entries()) {
		const over = /** @type {const} */ ([
			[it.level > 0 ? 'section heading' : 'paragraph', it.text, it.level > 0 ? LIMITS.section : LIMITS.paragraph],
			['paragraph title', it.title, LIMITS.paragraphTitle],
			[it.level > 0 ? 'section essence' : 'paragraph description', it.description, LIMITS.paragraphDescription]
		]).find(([, value, max]) => (value?.length ?? 0) > max);
		if (over) return `The ${over[0]} at place ${i + 1} is too long: it can be at most ${over[2].toLocaleString('en-US')} characters.`;
	}
	return null;
}

/**
 * Check the shape of a save sent by the client. The changes themselves are checked as they are applied.
 * @param {unknown} raw
 * @returns {Parameters<typeof saveText>[2] | null} null when it is malformed
 */
export function parseSave(raw) {
	const { base, save, put, splices, count } = /** @type {Record<string, unknown>} */ (raw ?? {});
	if (!Number.isInteger(base) || typeof save !== 'string' || !UUID.test(save)) return null;
	if (!Array.isArray(put) || !Array.isArray(splices) || !Number.isInteger(count)) return null;
	return { base: /** @type {number} */ (base), save, changes: /** @type {import('#lib/utilities/itemChanges.js').Changes} */ ({ put, splices, count }) };
}

/** the fields an imported-details entry may have: short strings describing where a text came from and its rights */
const DETAIL_FIELDS = ['source', 'sourceId', 'sourceUrl', 'title', 'author', 'authorYears', 'published', 'publisher', 'citation', 'identifier', 'license', 'rights', 'language', 'importedAt', 'titleEnglish', 'titleEnglishFrom', 'authorEnglish', 'authorEnglishFrom', ...ORIGINAL_ROLES.flatMap((r) => [r.field, `${r.field}Years`])];
const MAX_DETAILS = 100;

/**
 * Check and clean the imported details sent by the client: a list of entries, each a few short strings.
 * @param {unknown} raw
 * @returns {Record<string, string>[] | null} null when malformed; an empty list when none
 */
export function parseImportedDetails(raw) {
	if (raw === undefined || raw === null) return [];
	if (!Array.isArray(raw) || raw.length > MAX_DETAILS) return null;
	/** @type {Record<string, string>[]} */
	const entries = [];
	for (const entry of raw) {
		if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
		/** @type {Record<string, string>} */
		const clean = {};
		for (const field of DETAIL_FIELDS) {
			const v = /** @type {Record<string, unknown>} */ (entry)[field];
			if (v === undefined || v === null || v === '') continue;
			if (typeof v !== 'string') return null;
			// it is shown as a link, so only a web address is kept (a "javascript:" one would run)
			if (field === 'sourceUrl' && !isWebAddress(v.slice(0, 2000))) continue;
			clean[field] = v.slice(0, 2000);
		}
		if (Object.keys(clean).length) entries.push(clean);
	}
	return entries;
}

/**
 * A text's imported details with more added to them (those it has already are not added again): the rights follow
 * content that is brought in.
 * @param {unknown} had the text's own, as stored @param {Record<string, string>[]} add
 * @returns {Record<string, string>[] | null} null when there is nothing to add
 */
export function withDetails(had, add) {
	const details = /** @type {Record<string, string>[]} */ (had ?? []);
	const fresh = add.filter((d) => !details.some((h) => h.source === d.source && h.sourceUrl === d.sourceUrl && h.title === d.title));
	return fresh.length ? [...details, ...fresh].slice(0, MAX_DETAILS) : null;
}

/**
 * The user a request acts for (null when not signed in).
 * @param {App.Locals} locals
 */
function owner(locals) {
	return locals.user?.id ?? null;
}

/**
 * The texts the requester authors (shared ones included) or edits, most recently changed first.
 * @param {App.Locals} locals
 */
export async function listTexts(locals) {
	const uid = owner(locals);
	const rows = await db
		.select({ id: text_.id, title: text_.title, type: text_.type, tessellation: text_.tessellation, productionStatus: text_.productionStatus, visibility: text_.visibility, createdAt: text_.createdAt, updatedAt: text_.updatedAt })
		.from(text_)
		.where(uid ? and(or(ownedBy(uid), editedBy(uid)), ne(text_.productionStatus, PRE_IMPORT)) : isNull(text_.userId))
		.orderBy(desc(text_.updatedAt));
	const authors = await namedAuthors(rows.map((r) => r.id));
	return rows.map((r) => ({ ...r, author: authors.get(r.id)?.map((a) => a.name).join(', ') || null }));
}

/**
 * A text as the requester may read it, in its ordered list. What they may not see (a recanted or burned text's words)
 * is replaced by a mark in each place, so the shape stays for the commentaries to hang on; a commentary shows others
 * only its public comments.
 * @param {string} id
 * @param {App.Locals} locals
 * @returns {Promise<{ id: string, version: number, title: string, rallyStyle: string | null, publicized: boolean, access: 'author' | 'editor' | 'reader', canEdit: boolean, canComment: boolean, type: string, productionStatus: string, visibility: string, repressible: boolean, held: boolean, locks: { id: string, mine: boolean }[], lockedIds: string[], authors: string[], importedDetails: Record<string, string>[], items: Item[], characters: { id: string, name: string, story: string | null, speeches: number }[], tessellation: string | null, fog: string, beads: import('#lib/server/beadwork.js').Bead[], linkages: import('#lib/server/beadwork.js').Linkage[], regions: import('#lib/server/beadwork.js').Region[] } | null>}
 * (a beadwork has beads, linkages and regions, and no items)
 */
export async function loadText(id, locals) {
	const s = await standing(owner(locals), id);
	if (!s?.read) return null;
	const { row, author, editor } = s;
	let items = await itemsOf(id);
	if (row.type === 'commentary' && !(author || editor || s.overReferent)) {
		const open = new Set((await db.select({ id: paragraph.id }).from(textItem).innerJoin(paragraph, eq(paragraph.id, textItem.paragraphId)).where(and(eq(textItem.textId, id), eq(paragraph.public, true)))).map((r) => r.id));
		items = items.filter((i) => i.level > 0 || open.has(i.id));
	}
	if (!s.content || row.productionStatus === 'burned') {
		const mark = `[${row.productionStatus}]`;
		items = items.map((i) => ({ id: i.id, level: i.level, frontmatter: i.frontmatter, backmatter: i.backmatter, sectionType: i.sectionType, text: i.level > 0 ? `${'#'.repeat(i.level)} ${mark}` : mark }));
	}
	const canEdit = (author || editor) && !isLocked(row);
	const held = (author || editor) && (await isHeld(id));
	const co = (await authorIds(id)).length > 1;
	// a beadwork's words are told bead by bead
	const beadwork = row.tessellation ? await beadworkOf(id, /** @type {string} */ (owner(locals)), s.content && row.productionStatus !== 'burned') : { beads: [], linkages: [], regions: [] };
	if (row.tessellation) items = [];
	const [left] = await db.select({ id: renunciation.textId }).from(renunciation).innerJoin(userPersona, eq(userPersona.personaId, renunciation.personaId)).where(and(eq(renunciation.textId, id), eq(userPersona.userId, /** @type {string} */ (owner(locals))))).limit(1);
	// the characters who appear in the text, with how many of its paragraphs each speaks
	const characters = (
		await db
			.select({ id: character.id, name: character.name, story: character.story, image: characterText.image, color: characterText.color, initials: characterText.initials, speeches: sql`(select count(*) from ${textItem} where ${textItem.textId} = ${id} and ${textItem.characterId} = ${character.id})`.mapWith(Number) })
			.from(characterText)
			.innerJoin(character, eq(character.id, characterText.characterId))
			.where(eq(characterText.textId, id))
	).sort((a, b) => b.speeches - a.speeches || a.name.localeCompare(b.name));
	return {
		id: row.id,
		// (read before the items: if they change in between, the page's save is refused, and nothing is written over)
		version: row.version,
		title: row.title,
		rallyStyle: row.rallyStyle,
		publicized: !canEdit,
		access: author ? 'author' : editor ? 'editor' : 'reader',
		canEdit,
		canComment: s.comment,
		type: row.type,
		productionStatus: row.productionStatus,
		visibility: row.visibility,
		// whether the repress menu has anything in it for the requester
		repressible: ((author || editor) && (isPermanent(row) || held)) || (author && co) || !!left,
		// it can't be deleted: a bead stands for it, or for a commentary on it
		held,
		// the paragraphs of the text that are locked (see paragraphs.js), and which of them the requester may unlock
		locks: await locksOf(id, owner(locals)),
		lockedIds: row.type === 'commentary' ? [...(await lockedParagraphs(db, id))] : [],
		authors: await authorNames(id),
		importedDetails: /** @type {Record<string, string>[]} */ (row.importedDetails ?? []),
		items,
		characters,
		tessellation: row.tessellation,
		fog: row.fog,
		...beadwork
	};
}

/**
 * The text a user shows as their "about", as anyone may read it: only while it is published and public and is
 * credited to them (see `CREDITED`), so it can't give away a pseudonymous persona of theirs.
 * @param {string} id the chosen text
 * @param {string} uid the user whose about it is
 * @returns {Promise<{ title: string, items: Item[] } | null>}
 */
export async function publicAbout(id, uid) {
	const [row] = await db
		.select({ title: text_.title, productionStatus: text_.productionStatus, visibility: text_.visibility })
		.from(text_)
		// (a beadwork can't be an "about": it has no order to read in)
		.where(and(eq(text_.id, id), isNull(text_.tessellation), sql`exists (select 1 from ${CREDITED} c where c.text_id = ${id} and c.user_id = ${uid})`));
	return row && isPublication(row) ? { title: row.title, items: await itemsOf(id) } : null;
}

/**
 * A text's content, in order. Says nothing about who may read it: the callers check that.
 * @param {string} id
 * @param {Pick<typeof db, 'select'>} [conn] the database or a transaction
 * @returns {Promise<Item[]>}
 */
async function itemsOf(id, conn = db) {
	const rows = await conn
		.select({
			paragraphId: textItem.paragraphId,
			sectionId: textItem.sectionId,
			body: paragraph.body,
			paragraphTitle: paragraph.title,
			description: paragraph.description,
			title: section.title,
			essence: section.essence,
			level: textItem.level,
			frontmatter: textItem.frontmatter,
			backmatter: textItem.backmatter,
			sectionType: textItem.sectionType,
			characterId: textItem.characterId
		})
		.from(textItem)
		.leftJoin(paragraph, eq(paragraph.id, textItem.paragraphId))
		.leftJoin(section, eq(section.id, textItem.sectionId))
		.where(eq(textItem.textId, id))
		.orderBy(asc(textItem.position));
	const tagged = await sectionTagNames(conn, /** @type {string[]} */ (rows.map((r) => r.sectionId).filter((x) => x !== null)));
	return rows.map((r) =>
		r.sectionId
			? { id: r.sectionId, text: `${'#'.repeat(r.level ?? 1)} ${r.title}`, level: r.level ?? 1, frontmatter: r.frontmatter ?? false, backmatter: r.backmatter ?? false, ...(r.sectionType ? { sectionType: r.sectionType } : {}), ...(r.essence ? { description: r.essence } : {}), ...(tagged.get(r.sectionId) ? { tags: tagged.get(r.sectionId) } : {}) }
			: {
					id: /** @type {string} */ (r.paragraphId),
					text: r.body ?? '',
					level: 0,
					...(r.characterId ? { characterId: r.characterId } : {}),
					...(r.paragraphTitle ? { title: r.paragraphTitle } : {}),
					...(r.description ? { description: r.description } : {})
				}
	);
}

/** the texts whose words stay as they are even when another text that shares them is edited (see `isLocked`) */
const HELD_FAST = or(
	and(eq(text_.visibility, 'public'), eq(text_.productionStatus, 'published')),
	inArray(text_.productionStatus, ['recanted', 'burned']),
	and(eq(text_.productionStatus, 'sealed'), ne(text_.type, 'commentary'))
);

/**
 * Replace a text's arrangement with `items` (all or nothing).
 *
 * Paragraphs and sections are shared content, so a text only owns its arrangement:
 *  - an item whose id this text already used is updated in place (this is how edits save);
 *  - an item whose id is new is created;
 *  - an item whose id belongs to content only other texts use is linked, not changed
 *    (a save from one text never rewrites another text's content);
 *  - content that this text used and no text uses any more is deleted.
 * Content only texts the writer neither authors nor edits use can't be linked (that would be a way to read it), and
 * content a publication, palimpsest or sealed text also uses is never rewritten.
 * The text's version goes up, and so does that of every other text whose words this changes.
 * @param {Tx} tx
 * @param {string} id
 * @param {Item[]} items
 * @param {string} uid who is writing
 * @returns {Promise<number | null>} the text's new version; null (and nothing is written) when an item belongs to someone else's text
 */
async function writeItems(tx, id, items, uid) {
	const before = await tx
		.select({ paragraphId: textItem.paragraphId, sectionId: textItem.sectionId })
		.from(textItem)
		.where(eq(textItem.textId, id));
	const hadParagraphs = new Set(before.map((r) => r.paragraphId).filter((x) => x !== null));
	const hadSections = new Set(before.map((r) => r.sectionId).filter((x) => x !== null));

	for (const [column, had, level] of /** @type {const} */ ([[textItem.paragraphId, hadParagraphs, false], [textItem.sectionId, hadSections, true]])) {
		const fresh = items.filter((i) => i.level > 0 === level && !had.has(i.id)).map((i) => i.id);
		for (let k = 0; k < fresh.length; k += CHUNK) {
			const rows = await tx
				.select({ id: column, open: sql`bool_or(${or(ownedBy(uid), editedBy(uid))})` })
				.from(textItem)
				.innerJoin(text_, eq(text_.id, textItem.textId))
				.where(inArray(column, fresh.slice(k, k + CHUNK)))
				.groupBy(column);
			if (rows.some((r) => !r.open)) return null;
		}
	}
	// what a publication, palimpsest or sealed text holds stays as it is, whoever else uses it
	const kept = new Set();
	for (const column of [textItem.paragraphId, textItem.sectionId]) {
		const ids = /** @type {string[]} */ ([...(column === textItem.paragraphId ? hadParagraphs : hadSections)]);
		for (let k = 0; k < ids.length; k += CHUNK) {
			const rows = await tx
				.select({ id: column })
				.from(textItem)
				.innerJoin(text_, eq(text_.id, textItem.textId))
				.where(and(inArray(column, ids.slice(k, k + CHUNK)), ne(text_.id, id), HELD_FAST));
			for (const r of rows) kept.add(r.id);
		}
	}

	// (first, as it holds the text's row until all of this is written)
	const version = await raiseVersion(tx, id);
	await tx.delete(textItem).where(eq(textItem.textId, id));

	const paragraphs = items.filter((i) => i.level === 0).map((i) => ({ id: i.id, body: i.text, title: i.title ?? null, description: i.description ?? null }));
	const sections = items.filter((i) => i.level > 0).map((i) => ({ id: i.id, title: i.text.replace(/^#{1,6}\s*/, ''), essence: i.description ?? null }));
	const arranged = items.map((i, position) => ({
		textId: id,
		position,
		paragraphId: i.level === 0 ? i.id : null,
		sectionId: i.level > 0 ? i.id : null,
		level: i.level > 0 ? i.level : null,
		frontmatter: i.level > 0 && i.frontmatter === true,
		backmatter: i.level > 0 && i.backmatter === true,
		sectionType: i.level > 0 ? (i.sectionType ?? null) : null,
		characterId: i.level === 0 ? (i.characterId ?? null) : null
	}));

	// rows this text already had are rewritten where their words differ (edits); new ids are
	// created; ids that only other texts use are left exactly as they are
	const edited = { paragraphs: /** @type {string[]} */ ([]), sections: /** @type {string[]} */ ([]) };
	for (let k = 0; k < paragraphs.length; k += CHUNK) {
		const rows = paragraphs.slice(k, k + CHUNK);
		const own = rows.filter((r) => hadParagraphs.has(r.id) && !kept.has(r.id));
		const rest = rows.filter((r) => !hadParagraphs.has(r.id));
		if (own.length) {
			const changed = await tx.insert(paragraph).values(own).onConflictDoUpdate({
				target: paragraph.id,
				set: { body: sql`excluded.body`, title: sql`excluded.title`, description: sql`excluded.description` },
				setWhere: sql`(${paragraph.body}, ${paragraph.title}, ${paragraph.description}) is distinct from (excluded.body, excluded.title, excluded.description)`
			}).returning({ id: paragraph.id });
			for (const r of changed) edited.paragraphs.push(r.id);
		}
		if (rest.length) await tx.insert(paragraph).values(rest).onConflictDoNothing();
	}
	for (let k = 0; k < sections.length; k += CHUNK) {
		const rows = sections.slice(k, k + CHUNK);
		const own = rows.filter((r) => hadSections.has(r.id) && !kept.has(r.id));
		const rest = rows.filter((r) => !hadSections.has(r.id));
		if (own.length) {
			const changed = await tx.insert(section).values(own).onConflictDoUpdate({
				target: section.id,
				set: { title: sql`excluded.title`, essence: sql`excluded.essence` },
				setWhere: sql`(${section.title}, ${section.essence}) is distinct from (excluded.title, excluded.essence)`
			}).returning({ id: section.id });
			for (const r of changed) edited.sections.push(r.id);
		}
		if (rest.length) await tx.insert(section).values(rest).onConflictDoNothing();
	}
	// sections' tags are written with them (only where they differ from what is there; held content stays as it is)
	const wantTags = new Map(items.filter((i) => i.level > 0 && !kept.has(i.id)).map((i) => [i.id, i.tags ?? []]));
	const haveTags = new Map();
	for (let k = 0; k < sections.length; k += CHUNK) for (const [sid, names] of await sectionTagNames(tx, sections.slice(k, k + CHUNK).map((s) => s.id))) haveTags.set(sid, names);
	/** @type {Map<string, string[]>} */
	const retag = new Map();
	for (const [sid, names] of wantTags) {
		const had = haveTags.get(sid) ?? [];
		const a = names.map((n) => n.toLowerCase()).sort().join('\n');
		const b = had.map((n) => n.toLowerCase()).sort().join('\n');
		if (a !== b) retag.set(sid, names);
	}
	if (retag.size) {
		await setSectionTags(tx, uid, retag);
		for (const sid of retag.keys()) if (!edited.sections.includes(sid)) edited.sections.push(sid);
	}
	// a character who speaks a paragraph appears in the text; one that doesn't exist (any more) speaks nothing
	const voices = [...new Set(arranged.map((a) => a.characterId).filter((c) => c !== null))];
	const known = new Set();
	for (let k = 0; k < voices.length; k += CHUNK) for (const r of await tx.select({ id: character.id }).from(character).where(inArray(character.id, voices.slice(k, k + CHUNK)))) known.add(r.id);
	for (const a of arranged) if (a.characterId && !known.has(a.characterId)) a.characterId = null;
	if (known.size) await tx.insert(characterText).values([...known].map((characterId) => ({ characterId, textId: id }))).onConflictDoNothing();
	for (let k = 0; k < arranged.length; k += CHUNK) await tx.insert(textItem).values(arranged.slice(k, k + CHUNK));
	await raiseVersionsUsing(tx, textItem.paragraphId, edited.paragraphs, id);
	await raiseVersionsUsing(tx, textItem.sectionId, edited.sections, id);
	// whoever writes a paragraph is assigned to it (content linked from another text is assigned already)
	await assignWriter(tx, uid, id, paragraphs.filter((p) => !hadParagraphs.has(p.id)).map((p) => p.id));

	// drop content this text used that no text uses now
	const nowP = new Set(paragraphs.map((p) => p.id));
	const nowS = new Set(sections.map((s) => s.id));
	const goneP = [...hadParagraphs].filter((x) => !nowP.has(/** @type {string} */ (x)));
	const goneS = [...hadSections].filter((x) => !nowS.has(/** @type {string} */ (x)));
	for (let k = 0; k < goneP.length; k += CHUNK) {
		const ids = /** @type {string[]} */ (goneP.slice(k, k + CHUNK));
		await tx.delete(paragraph).where(and(inArray(paragraph.id, ids), notExists(tx.select().from(textItem).where(eq(textItem.paragraphId, paragraph.id)))));
	}
	for (let k = 0; k < goneS.length; k += CHUNK) {
		const ids = /** @type {string[]} */ (goneS.slice(k, k + CHUNK));
		await tx.delete(section).where(and(inArray(section.id, ids), notExists(tx.select().from(textItem).where(eq(textItem.sectionId, section.id)))));
	}
	await tx.update(text_).set({ updatedAt: new Date() }).where(eq(text_.id, id));
	return version;
}

/**
 * Create a text holding `items`.
 * @param {App.Locals} locals
 * @param {string} title
 * @param {Item[]} items
 * @param {string} visibility 'private' or 'public'
 * @param {string | null} [rallyStyle] the text's default rally type, when it is made by a rally
 * @param {Record<string, string>[]} [importedDetails] where the text was imported from, and its rights (from parseImportedDetails)
 * @param {string | null} [tessellation] makes it a beadwork of that tessellation, which starts with no content
 * @param {boolean} [preImport] a text found in an outside library, only being previewed (see PRE_IMPORT): private, and not yet claimed
 * @returns {Promise<{ id: string, version: number } | null>} null when an item belongs to someone else's text
 */
export async function createText(locals, title, items, visibility, rallyStyle = null, importedDetails = [], tessellation = null, preImport = false) {
	const uid = /** @type {string} */ (owner(locals));
	const personaId = await defaultPersonaId(uid);
	const [row] = await db.insert(text_).values({ userId: uid, personaId, visibility, rallyStyle, tessellation, title: title ?? 'Untitled', importedDetails: importedDetails.length ? importedDetails : null, ...(preImport ? { productionStatus: PRE_IMPORT } : {}) }).returning({ id: text_.id });
	if (personaId) await setAuthors(db, row.id, [personaId]);
	const version = await db.transaction((tx) => writeItems(tx, row.id, items, uid));
	if (version === null) {
		await db.delete(text_).where(eq(text_.id, row.id));
		return null;
	}
	if (!preImport) await finishImport(row.id, uid, importedDetails);
	return { id: row.id, version };
}

/**
 * What an import from an outside library brings with it (see exegeezer.js): the text's authors become The Exegeezer's
 * authority personae for the authors its details name (replacing the importer's own persona, which they may add back),
 * and, if no one has imported it before, a copy goes to The Exegeezer. A text with no author named keeps its owner's persona.
 * Those it credits in an original role (originalRoles.js) become authority personae too, credited on both (see `text_credit`).
 * @param {string} id the importer's text
 * @param {string} uid the importer
 * @param {Record<string, string>[]} allDetails
 */
async function finishImport(id, uid, allDetails) {
	const details = fromOpenSources(allDetails);
	if (!details.length) return;
	const named = importAuthors(details);
	const authors = named.length ? await authorityPersonae(db, named) : [];
	/** @type {(typeof textCredit.$inferInsert)[]} */
	const credits = [];
	for (const { role, people } of originalCredits(details)) {
		const ids = [...new Set(await authorityPersonae(db, people))];
		credits.push(...ids.map((personaId, position) => ({ textId: id, personaId, role, position })));
	}
	// the title's English version, when the text is made of the one import (a text strung together from several has its own title)
	if (details.length === 1 && details[0].titleEnglish && details[0].titleEnglish !== details[0].title) {
		await db.update(text_).set({ titleEnglish: details[0].titleEnglish.slice(0, 300), titleEnglishFrom: details[0].titleEnglishFrom || null }).where(eq(text_.id, id));
	}
	const exegeezer = await exegeezerId(db);
	// a copy for The Exegeezer, unless it holds this one already (an import by The Exegeezer is its own copy)
	if (exegeezer && uid !== exegeezer && !(await holdsImport(db, exegeezer, details))) await depositImport(id, exegeezer, authors, credits);
	if (authors.length) await setAuthors(db, id, authors);
	if (credits.length) await db.insert(textCredit).values(credits).onConflictDoNothing();
}

/**
 * A text from an outside library that The Exegeezer already stores, served from there instead of being fetched again, in
 * the shape the adapters answer with (see sources/index.js `fetchSourceText`). Null when it holds no copy of it.
 * @param {string} sourceName the source's name @param {string} sourceId the id the source gave the text
 */
export async function storedSourceText(sourceName, sourceId) {
	const held = await storedCopy(db, sourceName, sourceId);
	if (!held) return null;
	const [row] = await db.select({ title: text_.title, importedDetails: text_.importedDetails }).from(text_).where(eq(text_.id, held.id));
	const details = /** @type {Record<string, string>[]} */ (row?.importedDetails ?? [])[0];
	const items = await itemsOf(held.id);
	if (!details || !items.length) return null;
	return {
		title: row.title,
		sourceName,
		notes: [`This text was already stored here, so it was not fetched again from ${sourceName}${details.importedAt ? ` (it was fetched on ${details.importedAt})` : ''}.`],
		details,
		markdown: items.map((i) => i.text).join('\n\n')
	};
}

/**
 * Save a copy of an imported text under The Exegeezer, by the authority personae of its authors: published and public,
 * since it is the app's own library. Its characters, if the importer had them found, are made again as The Exegeezer's
 * own, so that the authoritative copy does not change with theirs.
 * @param {string} id the text copied @param {string} exegeezer The Exegeezer's account @param {string[]} authors
 * @param {(typeof textCredit.$inferInsert)[]} credits its original credits
 */
async function depositImport(id, exegeezer, authors, credits) {
	const [row] = await db.select().from(text_).where(eq(text_.id, id));
	if (!row) return;
	const items = (await itemsOf(id)).map((i) => ({ ...i, id: crypto.randomUUID() }));
	const [copy] = await db
		.insert(text_)
		.values({ userId: exegeezer, personaId: authors[0] ?? null, visibility: 'public', productionStatus: 'published', publishedAt: new Date(), title: row.title, titleEnglish: row.titleEnglish, titleEnglishFrom: row.titleEnglishFrom, importedDetails: row.importedDetails })
		.returning({ id: text_.id });
	await setAuthors(db, copy.id, authors);
	if (credits.length) await db.insert(textCredit).values(credits.map((c) => ({ ...c, textId: copy.id })));
	await db.transaction(async (tx) => {
		const voices = [...new Set(items.flatMap((i) => (i.characterId ? [i.characterId] : [])))];
		const theirs = voices.length ? await tx.select({ id: character.id, name: character.name }).from(character).where(inArray(character.id, voices)) : [];
		const made = theirs.length ? await makeCast(tx, exegeezer, row.title, theirs.map((c) => ({ ...c, role: '', description: '' }))) : new Map();
		await writeItems(tx, copy.id, items.map((i) => (i.characterId ? { ...i, characterId: made.get(i.characterId) } : i)), exegeezer);
	});
}

/**
 * Claim a text being previewed (see PRE_IMPORT): it becomes an ordinary draft of its owner, who is the one previewing it.
 * @param {string} id
 * @param {App.Locals} locals
 * @returns {Promise<boolean>} false when there is no such text of the requester's, or it is not being previewed
 */
export async function claimText(id, locals) {
	const uid = owner(locals);
	if (!uid) return false;
	const claimed = await db
		.update(text_)
		.set({ productionStatus: 'draft' })
		.where(and(eq(text_.id, id), eq(text_.userId, uid), eq(text_.productionStatus, PRE_IMPORT)))
		.returning({ id: text_.id, importedDetails: text_.importedDetails });
	if (!claimed.length) return false;
	await finishImport(id, uid, /** @type {Record<string, string>[]} */ (claimed[0].importedDetails ?? []));
	return true;
}

/**
 * Throw away a text being previewed that was not claimed. Anything else is left alone.
 * @param {string} id
 * @param {App.Locals} locals
 * @returns {Promise<boolean>} whether one was thrown away
 */
export async function discardPreImport(id, locals) {
	const uid = owner(locals);
	if (!uid || !UUID.test(id)) return false;
	return db.transaction(async (tx) => {
		const [row] = await tx.select({ id: text_.id }).from(text_).where(and(eq(text_.id, id), eq(text_.userId, uid), eq(text_.productionStatus, PRE_IMPORT))).for('update');
		if (!row) return false;
		await destroyPreImport(tx, id);
		return true;
	});
}

/** A previewed text, and the characters found in it that are in no other. @param {any} tx @param {string} id */
async function destroyPreImport(tx, id) {
	const characters = await castOf(tx, id);
	await destroyText(tx, id);
	await dropUnused(tx, characters);
}

/**
 * Throw away every text still being previewed that is older than a while: a tab closed without a word (a crash, a
 * lost connection) leaves one behind.
 * @param {number} [hours]
 */
export async function sweepPreImports(hours = 12) {
	const old = await db.select({ id: text_.id }).from(text_).where(and(eq(text_.productionStatus, PRE_IMPORT), lt(text_.createdAt, new Date(Date.now() - hours * 3600_000))));
	for (const { id } of old) await db.transaction((tx) => destroyPreImport(tx, id));
}

/**
 * Save the changes made to a text's contents. Its authors and editors may, while its words are open to change; in a
 * published commentary the public comments are not. The changes are applied to the text as it is stored and the result
 * written whole (all or nothing), so only changes made against the current version are taken.
 * @param {string} id
 * @param {App.Locals} locals
 * @param {{ base: number, save: string, changes: import('#lib/utilities/itemChanges.js').Changes }} request the version
 * the changes were made against, an id for this save (the same if it is sent again), and the changes
 * @param {Record<string, string>[]} [addDetails] imported details to add to the text's own (an import into an existing text)
 * @returns {Promise<{ version: number } | { problem: string, consent?: string[] } | false | 'locked' | 'sealed' | 'memory' | 'paragraph' | 'foreign' | 'stale'>} the
 * text's version once saved; why the changes can't be saved; false when the text does not exist or is not the
 * requester's to edit; 'stale' when the text has changed since the version the changes were made against
 */
export async function saveText(id, locals, { base, save, changes }, addDetails = []) {
	const uid = owner(locals);
	const s = await standing(uid, id);
	if (!uid || !s || !(s.author || s.editor)) return false;
	return db.transaction(async (tx) => {
		// the row is held until the end, so no other write comes between reading the text and writing it
		const [row] = await tx.select().from(text_).where(eq(text_.id, id)).for('update');
		if (!row) return false;
		if (row.tessellation) return { problem: 'Beadwork is changed bead by bead.' };
		if (row.lastSave === save) return { version: row.version };
		if (isLocked(row)) return isSealed(row) ? 'sealed' : 'locked';
		if (row.version !== base) return 'stale';
		// a work under one ShareAlike licence never comes into a text that carries the other (see licenses.js)
		if (bringingIn(/** @type {Record<string, string>[] | null} */ (row.importedDetails), addDetails).conflict) return { problem: CONFLICT_MESSAGE };
		const had = await itemsOf(id, tx);
		const items = parseItems(applyChanges(had, changes));
		if (!items) return { problem: "The changes don't fit the saved text. Reload the page." };
		const long = tooLong(items);
		if (long) return { problem: long };
		if (row.type === 'commentary') {
			const locked = await lockedParagraphs(tx, id);
			const next = new Map(items.map((i) => [i.id, i]));
			const same = (/** @type {Item} */ a, /** @type {Item | undefined} */ b) => !!b && a.text === b.text && (a.title ?? '') === (b.title ?? '') && (a.description ?? '') === (b.description ?? '');
			if (!had.every((i) => !locked.has(i.id) || same(i, next.get(i.id)))) return 'memory';
		}
		// a locked paragraph is changed or taken out only by those it is assigned to; one with several authors is deleted
		// only with their consent
		const nextById = new Map(items.map((i) => [i.id, i]));
		const touched = had.filter((i) => i.level === 0).filter((i) => {
			const n = nextById.get(i.id);
			return !n || n.text !== i.text || (n.title ?? '') !== (i.title ?? '') || (n.description ?? '') !== (i.description ?? '');
		}).map((i) => i.id);
		if ((await lockedAgainst(tx, uid, touched)).length) return 'paragraph';
		const taken = touched.filter((pid) => !nextById.has(pid));
		const unconsented = await needConsentToDelete(tx, uid, id, taken);
		if (unconsented.length) return { problem: PARAGRAPH_CONSENT_MESSAGE, consent: unconsented };
		const version = await writeItems(tx, id, items, uid);
		if (version === null) return 'foreign';
		const details = withDetails(row.importedDetails, addDetails);
		await tx
			.update(text_)
			.set({ lastSave: save, ...(details ? { importedDetails: details } : {}) })
			.where(eq(text_.id, id));
		if (row.type === 'commentary') await syncCommentary(tx, id);
		return { version };
	});
}

/** @param {unknown} v */
export const isRallyStyle = (v) => typeof v === 'string' && ['compose', 'copy', 'recall', 'dictate'].includes(v);

/**
 * Give a text its default rally type.
 * @param {string} id
 * @param {App.Locals} locals
 * @param {string} rallyStyle
 * @returns {Promise<true | false | 'locked' | 'sealed'>} false when the text does not exist or is not the requester's; 'locked' when it is published and public, 'sealed' when it is sealed
 */
export async function setRallyStyle(id, locals, rallyStyle) {
	const s = await standing(owner(locals), id);
	if (!s || !(s.author || s.editor)) return false;
	if (isLocked(s.row)) return isSealed(s.row) ? 'sealed' : 'locked';
	await db.update(text_).set({ rallyStyle }).where(eq(text_.id, id));
	return true;
}

/**
 * Set how a text draws one of its characters. The looks are the text's own: the character looks as before in other texts.
 * @param {string} id the text's
 * @param {App.Locals} locals
 * @param {string} characterId
 * @param {{ image: string | null, color: string | null, initials: string | null }} look checked by `parseLook`
 * @returns {Promise<boolean | 'locked'>} false when the text is not the requester's to write or the character is not in it
 */
export async function setCharacterLook(id, locals, characterId, look) {
	const s = await standing(owner(locals), id);
	if (!s || !(s.author || s.editor)) return false;
	if (isLocked(s.row)) return 'locked';
	const set = await db.update(characterText).set(look).where(and(eq(characterText.textId, id), eq(characterText.characterId, characterId))).returning({ id: characterText.characterId });
	return set.length > 0;
}

/** @param {unknown} v */
export const isVisibility = (v) => typeof v === 'string' && VISIBILITIES.includes(v);

/**
 * What the profile's lists say about commentaries: which of the user's texts have one (their own, or a public one by
 * anybody), and for each of the user's commentaries the text it glosses and how many comments it holds.
 * @param {string} uid
 */
export async function commentaryOverview(uid) {
	const referent = alias(text_, 'referent');
	const owned = new Set((await db.select({ id: text_.id }).from(text_).where(ownedBy(uid))).map((t) => t.id));
	const glossing = await db
		.select({ on: text_.commentaryOn })
		.from(text_)
		.innerJoin(referent, eq(referent.id, text_.commentaryOn))
		.where(and(ownedBy(uid, referent), or(ownedBy(uid), eq(text_.visibility, 'public'))));
	const mine = await db
		.select({ id: text_.id, refId: referent.id, refTitle: referent.title, refType: referent.type, refVisibility: referent.visibility })
		.from(text_)
		.innerJoin(referent, eq(referent.id, text_.commentaryOn))
		.where(ownedBy(uid));
	const counts = await db
		.select({ id: comment.commentaryId, n: count() })
		.from(comment)
		.innerJoin(text_, eq(text_.id, comment.commentaryId))
		.where(ownedBy(uid))
		.groupBy(comment.commentaryId);
	const comments = new Map(counts.map((c) => [c.id, c.n]));
	return {
		/** ids of the user's texts that have a commentary */
		commented: new Set(glossing.map((g) => g.on)),
		/** commentary id -> its referent (named only if the user may know its title) and its number of comments */
		commentaries: new Map(
			mine.map((c) => [
				c.id,
				{
					referent: {
						kind: /** @type {'text' | 'commentary'} */ (c.refType === 'commentary' ? 'commentary' : 'text'),
						title: owned.has(c.refId) || c.refVisibility === 'public' ? c.refTitle : null
					},
					comments: comments.get(c.id) ?? 0
				}
			])
		)
	};
}

/**
 * A text's properties (everything but its content), for the settings modal: for its authors, and (to read, and to
 * propose from) its editors.
 * @param {string} id
 * @param {App.Locals} locals
 */
export async function loadTextProperties(id, locals) {
	const s = await standing(owner(locals), id);
	if (!s || !(s.author || s.editor)) return null;
	const { row } = s;
	const editors = await db.select({ id: textEditor.personaId }).from(textEditor).where(eq(textEditor.textId, id));
	const shares = await db.select({ userId: textShare.userId, groupId: textShare.groupId, privilege: textShare.privilege }).from(textShare).where(eq(textShare.textId, id));
	return {
		id: row.id,
		title: row.title,
		description: row.description ?? '',
		type: row.type,
		access: s.author ? 'author' : 'editor',
		personaIds: await authorIds(id),
		editorIds: editors.map((e) => e.id),
		shares,
		productionStatus: row.productionStatus,
		visibility: row.visibility,
		publishAt: row.publishAt?.toISOString() ?? null,
		circulatedAt: row.circulatedAt?.toISOString() ?? null,
		commentPolicy: row.commentPolicy,
		fog: row.fog,
		tessellated: !!row.tessellation,
		tessellation: row.tessellation,
		// (each bead named in few words, for the initial tiles' map)
		beads: row.tessellation
			? (await beadworkOf(id, /** @type {string} */ (owner(locals)), s.content)).beads.map((b) => {
					const words = b.kind === 'paragraph' ? b.title || b.text || 'Empty paragraph' : b.kind === 'text' ? (b.state === 'confidential' ? 'Confidential' : b.title) : 'Bead';
					return { id: b.id, q: b.q, r: b.r, initial: !!b.initial, name: words.length > 60 ? `${words.slice(0, 60).trimEnd()}…` : words };
				})
			: [],
		importedDetails: /** @type {Record<string, string>[]} */ (row.importedDetails ?? []),
		publicized: isPermanent(row),
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString()
	};
}

/**
 * A text's authors (persona ids), first author first.
 * @param {string} textId
 * @returns {Promise<string[]>}
 */
export async function authorIds(textId) {
	const rows = await db.select({ id: textAuthor.personaId }).from(textAuthor).where(eq(textAuthor.textId, textId)).orderBy(asc(textAuthor.position));
	return rows.map((r) => r.id);
}

/**
 * Set a text's authors (in order); `text.persona_id` follows the first one. The authors' users own the text, so
 * if the account it is saved under no longer has an author persona, it is saved under one that does.
 * @param {Pick<typeof db, 'delete' | 'insert' | 'update'>} conn the database or a transaction
 * @param {string} textId
 * @param {string[]} personaIds
 */
export async function setAuthors(conn, textId, personaIds) {
	await conn.delete(textAuthor).where(eq(textAuthor.textId, textId));
	if (personaIds.length) await conn.insert(textAuthor).values(personaIds.map((personaId, position) => ({ textId, personaId, position })));
	// (the current account sorts first, so it stays whenever it still has an author persona)
	const userId = sql`coalesce((
		select up.user_id from text_author a join user_persona up on up.persona_id = a.persona_id
		where a.text_id = ${textId}
		order by (up.user_id = "text"."user_id") desc nulls last, a.position, up.created_at limit 1), "text"."user_id")`;
	await conn.update(text_).set({ personaId: personaIds[0] ?? null, userId }).where(eq(text_.id, textId));
}

/**
 * Each text's authors in order, named as anyone sees them (a user's "self" shows as their profile name).
 * @param {string[]} textIds
 * @returns {Promise<Map<string, { id: string, name: string }[]>>}
 */
export async function namedAuthors(textIds) {
	/** @type {Map<string, { id: string, name: string, nameEnglish: string | null }[]>} */
	const out = new Map();
	for (let k = 0; k < textIds.length; k += CHUNK) {
		const rows = await db
			.select({ textId: textAuthor.textId, id: persona.id, name: persona.name, nameEnglish: persona.nameEnglish, userName: user.name })
			.from(textAuthor)
			.innerJoin(persona, eq(persona.id, textAuthor.personaId))
			.leftJoin(userPersona, and(eq(userPersona.personaId, persona.id), eq(userPersona.isSelf, true)))
			.leftJoin(user, eq(user.id, userPersona.userId))
			.where(inArray(textAuthor.textId, textIds.slice(k, k + CHUNK)))
			.orderBy(asc(textAuthor.position));
		for (const r of rows) out.set(r.textId, [...(out.get(r.textId) ?? []), { id: r.id, name: r.userName || r.name, nameEnglish: r.userName ? null : r.nameEnglish }]);
	}
	return out;
}

/**
 * The names a text is by, in order.
 * @param {string} textId
 * @returns {Promise<string[]>}
 */
async function authorNames(textId) {
	return (await namedAuthors([textId])).get(textId)?.map((a) => a.name) ?? [];
}

/**
 * The personae the requester may write as, named as authors (their "self" shows as their profile name).
 * @param {App.Locals} locals
 */
export async function authorChoices(locals) {
	const uid = owner(locals);
	if (!uid) return [];
	const rows = await db
		.select({ id: persona.id, name: persona.name, isSelf: userPersona.isSelf })
		.from(userPersona)
		.innerJoin(persona, eq(userPersona.personaId, persona.id))
		.where(eq(userPersona.userId, uid))
		.orderBy(desc(userPersona.isSelf), asc(persona.createdAt));
	return rows.map((r) => ({ id: r.id, name: r.isSelf ? (locals.user?.name || r.name) : r.name }));
}

/**
 * The authors a text's settings can list: the requester's personae, then the text's other authors (which can be
 * kept or removed, not added).
 * @param {string} textId
 * @param {App.Locals} locals
 */
export async function authorOptions(textId, locals) {
	const choices = await authorChoices(locals);
	const others = (await namedAuthors([textId])).get(textId)?.filter((a) => !choices.some((c) => c.id === a.id)) ?? [];
	return [...choices, ...others];
}

/**
 * Save a fork of a text, `COPYOF--<title>`: a private draft with fresh paragraph and section ids, and a record of what
 * it was forked from. Says nothing about who may fork what: that is `forkText`'s.
 * @param {{ uid: string, row: typeof text_.$inferSelect, items: Item[], authors: string[], commentPolicy?: string }} from
 * @returns {Promise<string>} the fork's id
 */
async function copyText({ uid, row, items, authors, commentPolicy }) {
	const id = await db.transaction(async (tx) => {
		const [copy] = await tx
			.insert(text_)
			.values({
				// the fork is saved under whoever made it
				userId: uid,
				personaId: authors[0] ?? null,
				type: row.type,
				commentaryOn: row.commentaryOn,
				commentPolicy,
				tessellation: row.tessellation,
				fog: row.fog,
				description: row.description,
				importedDetails: row.importedDetails,
				title: `COPYOF--${row.title}`.slice(0, 200)
			})
			.returning({ id: text_.id });
		await tx.insert(textFork).values({ textId: copy.id, forkedFrom: row.id });
		// the original credits go with the words
		const credits = await tx.select().from(textCredit).where(eq(textCredit.textId, row.id));
		if (credits.length) await tx.insert(textCredit).values(credits.map((c) => ({ ...c, textId: copy.id })));
		return copy.id;
	});
	await setAuthors(db, id, authors);
	const copies = items.map((i) => ({ ...i, id: crypto.randomUUID() }));
	await db.transaction(async (tx) => {
		await writeItems(tx, id, copies, uid);
		if (row.tessellation) await copyBeadwork(tx, row.id, id, new Map(items.map((i, k) => [i.id, copies[k].id])));
	});
	if (row.type === 'commentary') await syncCommentary(db, id);
	return id;
}

/**
 * Whether a user may fork a text: it must be public (a private text is never forked, nor are its parts copied), and
 * they must be able to see what it says. A fork of a commentary is another commentary on the same text, so unless the
 * commentary is theirs they must also be allowed to comment on that text.
 * @param {string} uid
 * @param {import('#lib/server/access.js').Standing} s
 */
async function mayFork(uid, s) {
	if (s.row.visibility !== 'public' || !s.content) return false;
	if (s.author || !s.row.commentaryOn) return true;
	return !!(await standing(uid, s.row.commentaryOn))?.comment;
}

/**
 * What a user may do with a text listed on someone's page, whether they have a commentary on it already (`mine`), and
 * whether they have marked it as read.
 * @param {string} uid
 * @param {string} textId
 * @returns {Promise<{ comment: boolean, fork: boolean, mine: boolean, markedRead: boolean }>}
 */
export async function listedActions(uid, textId) {
	const s = await standing(uid, textId);
	if (!s?.read) return { comment: false, fork: false, mine: false, markedRead: false };
	const [mark] = await db.select({ id: textRead.textId }).from(textRead).where(and(eq(textRead.userId, uid), eq(textRead.textId, textId)));
	return { comment: s.comment, fork: await mayFork(uid, s), mine: !!(await commentaryBy(db, uid, textId)), markedRead: !!mark };
}

/**
 * Mark a text the requester may read as read, or take the mark off. The mark is theirs alone.
 * @param {string} textId
 * @param {App.Locals} locals
 * @param {boolean} on
 * @returns {Promise<boolean>} false when there is no such text for them
 */
export async function markRead(textId, locals, on) {
	const uid = owner(locals);
	if (!uid || !(await standing(uid, textId))?.read) return false;
	if (on) await db.insert(textRead).values({ userId: uid, textId }).onConflictDoNothing();
	else await db.delete(textRead).where(and(eq(textRead.userId, uid), eq(textRead.textId, textId)));
	return true;
}

/**
 * Fork a text the requester may read into their own texts. An author's fork has all of it and its comment policy, and
 * is by the original's authors that are the author's alone (failing any, their "self"): anyone else joins only by
 * invitation. Anyone else's fork holds only what they are shown of the text (so, of a commentary, its public comments),
 * is written as their "self" persona and starts with the usual comment policy.
 * @param {string} id
 * @param {App.Locals} locals
 * @returns {Promise<{ ok: true, id: string } | { ok: false, status: number, message: string }>}
 */
export async function forkText(id, locals) {
	const uid = owner(locals);
	const s = await standing(uid, id);
	const missing = /** @type {const} */ ({ ok: false, status: 404, message: 'No such text' });
	if (!uid || !s?.read) return missing;
	if (s.row.visibility !== 'public') return { ok: false, status: 403, message: "A private text can't be forked." };
	if (!(await mayFork(uid, s))) return { ok: false, status: 403, message: "You can't fork this." };
	const self = await selfPersonaId(uid);
	const selfOnly = self ? [self] : [];
	if (s.author) {
		const had = await authorIds(id);
		const links = had.length ? await db.select().from(userPersona).where(inArray(userPersona.personaId, had)) : [];
		const alone = had.filter((p) => links.some((l) => l.personaId === p) && links.every((l) => l.personaId !== p || l.userId === uid));
		return { ok: true, id: await copyText({ uid, row: s.row, items: await itemsOf(id), authors: alone.length ? alone : selfOnly, commentPolicy: s.row.commentPolicy }) };
	}
	const shown = await loadText(id, locals);
	if (!shown) return missing;
	// (whoever may fork may see all a beadwork's paragraphs; its text bubbles show each reader only what they may see)
	return { ok: true, id: await copyText({ uid, row: s.row, items: s.row.tessellation ? await itemsOf(id) : shown.items, authors: selfOnly }) };
}

/**
 * A user's commentaries on a text (they may write several): those saved under their account first, then the others
 * they co-own, oldest first in each.
 * @param {Pick<typeof db, 'select'>} conn the database or a transaction
 * @param {string} uid
 * @param {string} textId the text commented on
 */
function commentariesBy(conn, uid, textId) {
	return conn
		.select({ id: text_.id, productionStatus: text_.productionStatus, visibility: text_.visibility })
		.from(text_)
		.where(and(eq(text_.commentaryOn, textId), ownedBy(uid)))
		.orderBy(sql`(${text_.userId} = ${uid}) desc nulls last`, asc(text_.createdAt));
}

/**
 * The one of a user's commentaries on a text that their tags on it are kept on: the first of `commentariesBy`.
 * @param {Pick<typeof db, 'select'>} conn the database or a transaction
 * @param {string} uid
 * @param {string} textId the text commented on
 */
export async function commentaryBy(conn, uid, textId) {
	return (await commentariesBy(conn, uid, textId))[0] ?? null;
}

/**
 * A new, empty commentary on a text, written as the user's "self" persona.
 * @param {Pick<typeof db, 'delete' | 'insert' | 'update'>} conn the database or a transaction
 * @param {{ uid: string, personaId: string | null, textId: string, title: string }} commentary
 */
async function createCommentary(conn, { uid, personaId, textId, title }) {
	const [row] = await conn
		.insert(text_)
		.values({ userId: uid, personaId, type: 'commentary', commentaryOn: textId, title })
		.returning({ id: text_.id, productionStatus: text_.productionStatus, visibility: text_.visibility });
	if (personaId) await setAuthors(conn, row.id, [personaId]);
	return row;
}

/**
 * The id of a user's commentary on a text, made if they have none. Whether they may comment is for the caller to decide.
 * @param {string} uid
 * @param {{ id: string, title: string }} original the text commented on
 */
export async function ensureCommentary(uid, original) {
	const personaId = await selfPersonaId(uid);
	const title = commentaryTitle(await authorNames(original.id), original.title);
	return db.transaction(async (tx) => {
		const commentary = (await commentaryBy(tx, uid, original.id)) ?? (await createCommentary(tx, { uid, personaId, textId: original.id, title }));
		await syncCommentary(tx, commentary.id);
		return commentary.id;
	});
}

/**
 * Begin another commentary of the requester's on a text: a new, empty one titled `COMMENTARY ON -- <title>`, however
 * many they have already.
 * @param {string} textId the text commented on
 * @param {App.Locals} locals
 * @returns {Promise<{ ok: true, id: string } | { ok: false, status: number, message: string }>}
 */
export async function newCommentary(textId, locals) {
	const uid = owner(locals);
	const s = await standing(uid, textId);
	if (!uid || !s?.read) return { ok: false, status: 404, message: 'No such text' };
	if (!s.comment) return { ok: false, status: 403, message: "You can't comment on this text." };
	const personaId = await selfPersonaId(uid);
	const title = `COMMENTARY ON -- ${s.row.title}`.slice(0, 200);
	const id = await db.transaction(async (tx) => {
		const commentary = await createCommentary(tx, { uid, personaId, textId, title });
		await syncCommentary(tx, commentary.id);
		return commentary.id;
	});
	return { ok: true, id };
}

/**
 * Leave a comment on one or more paragraphs of a text (a section is commented on by naming all its paragraphs). A commentary
 * is a text too, so it can be commented on in turn. The comment is a paragraph in a commentary of the requester's on that
 * text: the first of `commentariesBy` that isn't repressed. If there is none, one is created (named "Commentary on
 * <authors>'s <title>"), so a comment never exists without a text to belong to. Who may comment is `standing`'s answer.
 * A comment is private (for the authors' and editors' eyes) unless marked public.
 * @param {string} textId the text commented on
 * @param {App.Locals} locals
 * @param {string[]} paragraphIds the paragraphs commented on (paragraphs of that text)
 * @param {string} body the comment
 * @param {boolean} [open] mark it public
 * @param {string} [distillate] a first distillate of it: the passage commented on in one sentence (empty = none)
 * @returns {Promise<{ ok: true, commentaryId: string, commentId: string, created: boolean } | { ok: false, status: number, message: string }>}
 */
export async function addComment(textId, locals, paragraphIds, body, open = false, distillate = '') {
	const uid = owner(locals);
	const s = await standing(uid, textId);
	if (!uid || !s?.read) return { ok: false, status: 404, message: 'No such text' };
	if (!s.comment) return { ok: false, status: 403, message: isPalimpsest(s.row) ? "A repressed text takes no new comments." : "You can't comment on this text." };
	if (!body.trim()) return { ok: false, status: 400, message: 'Write a comment.' };
	if (body.trim().length > LIMITS.comment) return { ok: false, status: 400, message: COMMENT_TOO_LONG };
	const wrong = distillateProblem(distillate, 'paragraph', "A comment's");
	if (wrong) return { ok: false, status: 400, message: wrong };
	const targets = [...new Set(paragraphIds)];
	if (!targets.length || targets.length > CHUNK || !targets.every((id) => UUID.test(id))) return { ok: false, status: 400, message: 'Choose a paragraph.' };
	const onText = await db.select({ p: textItem.paragraphId }).from(textItem).where(and(eq(textItem.textId, textId), inArray(textItem.paragraphId, targets)));
	if (new Set(onText.map((r) => r.p)).size !== targets.length) return { ok: false, status: 400, message: "That paragraph isn't in this text." };
	const personaId = await selfPersonaId(uid);
	const title = commentaryTitle(await authorNames(textId), s.row.title);

	return db.transaction(async (tx) => {
		let commentary = (await commentariesBy(tx, uid, textId)).find((c) => !isPalimpsest(c));
		const created = !commentary;
		if (!commentary) {
			commentary = await createCommentary(tx, { uid, personaId, textId, title });
		}
		await raiseVersion(tx, commentary.id);
		const [{ n }] = await tx.select({ n: sql`count(*)::int` }).from(textItem).where(eq(textItem.textId, commentary.id));
		const [para] = await tx.insert(paragraph).values({ body: body.trim(), public: open }).returning({ id: paragraph.id });
		await tx.insert(textItem).values({ textId: commentary.id, position: Number(n), paragraphId: para.id });
		const [row] = await tx.insert(comment).values({ commentaryId: commentary.id, bodyParagraphId: para.id }).returning({ id: comment.id });
		await tx.insert(commentParagraph).values(targets.map((paragraphId) => ({ commentId: row.id, paragraphId })));
		if (distillate.trim()) {
			const by = (await authorPersonaOn(uid, commentary.id, tx)) ?? personaId;
			await tx.insert(distillateTable).values({ paragraphId: para.id, body: distillate.trim(), personaId: by, userId: uid });
		}
		await syncCommentary(tx, commentary.id);
		return { ok: true, commentaryId: commentary.id, commentId: row.id, created };
	});
}

/**
 * One of the requester's comments on a text (in a commentary they author or edit), if it may still change.
 * @param {string} textId the text commented on
 * @param {App.Locals} locals
 * @param {string} commentId
 * @returns {Promise<{ ok: true, commentaryId: string, paragraphId: string } | { ok: false, status: number, message: string }>}
 */
export async function ownComment(textId, locals, commentId) {
	const uid = owner(locals);
	const missing = /** @type {const} */ ({ ok: false, status: 404, message: 'No such comment' });
	if (!uid || !UUID.test(textId) || !UUID.test(commentId)) return missing;
	const [row] = await db
		.select({ commentaryId: comment.commentaryId, paragraphId: comment.bodyParagraphId, productionStatus: text_.productionStatus, visibility: text_.visibility })
		.from(comment)
		.innerJoin(text_, eq(text_.id, comment.commentaryId))
		.where(and(eq(comment.id, commentId), eq(text_.commentaryOn, textId), or(ownedBy(uid), editedBy(uid))));
	if (!row) return missing;
	if (isPalimpsest(row) || (await lockedParagraphs(db, row.commentaryId)).has(row.paragraphId)) return { ok: false, status: 409, message: PUBLIC_MEMORY_MESSAGE };
	return { ok: true, commentaryId: row.commentaryId, paragraphId: row.paragraphId };
}

/**
 * Change the words of a comment of the requester's, on this text.
 * @param {string} textId the text commented on
 * @param {App.Locals} locals
 * @param {string} commentId
 * @param {string} body the comment's new words
 * @returns {Promise<{ ok: true, commentaryId: string } | { ok: false, status: number, message: string }>}
 */
export async function editComment(textId, locals, commentId, body) {
	const row = await ownComment(textId, locals, commentId);
	if (!row.ok) return row;
	if (!body.trim()) return { ok: false, status: 400, message: 'Write a comment.' };
	if (body.trim().length > LIMITS.comment) return { ok: false, status: 400, message: COMMENT_TOO_LONG };
	const held = await db.transaction(async (tx) => {
		// words that a text whose words can't change has taken up stay as they are
		const [fast] = await tx.select({ id: text_.id }).from(textItem).innerJoin(text_, eq(text_.id, textItem.textId)).where(and(eq(textItem.paragraphId, row.paragraphId), ne(text_.id, row.commentaryId), HELD_FAST)).limit(1);
		if (fast) return true;
		// (the commentary, and any other text that has taken up these words)
		await raiseVersionsUsing(tx, textItem.paragraphId, [row.paragraphId]);
		await tx.update(paragraph).set({ body: body.trim() }).where(eq(paragraph.id, row.paragraphId));
		await tx.update(text_).set({ updatedAt: new Date() }).where(eq(text_.id, row.commentaryId));
		return false;
	});
	if (held) return { ok: false, status: 409, message: "These words are also in a text that can't be changed." };
	return { ok: true, commentaryId: row.commentaryId };
}

/**
 * Delete one of the requester's comments on this text: its row, and its words in their commentary. The commentary
 * itself stays, even when this was its last comment.
 * @param {string} textId the text commented on
 * @param {App.Locals} locals
 * @param {string} commentId
 * @returns {Promise<{ ok: true, commentaryId: string } | { ok: false, status: number, message: string }>}
 */
export async function deleteComment(textId, locals, commentId) {
	const row = await ownComment(textId, locals, commentId);
	if (!row.ok) return row;
	await db.transaction(async (tx) => {
		await raiseVersion(tx, row.commentaryId);
		await tx.delete(comment).where(eq(comment.id, commentId));
		const inCommentary = eq(textItem.textId, row.commentaryId);
		const [gone] = await tx.delete(textItem).where(and(inCommentary, eq(textItem.paragraphId, row.paragraphId))).returning({ position: textItem.position });
		if (gone) {
			// close the gap, so positions stay 0, 1, 2… (by way of negative numbers: no two rows may share a position, even midway)
			await tx.update(textItem).set({ position: sql`-${textItem.position}` }).where(and(inCommentary, gt(textItem.position, gone.position)));
			await tx.update(textItem).set({ position: sql`-${textItem.position} - 1` }).where(and(inCommentary, lt(textItem.position, 0)));
		}
		// words another text has taken up stay with it
		await tx.delete(paragraph).where(and(eq(paragraph.id, row.paragraphId), notExists(tx.select().from(textItem).where(eq(textItem.paragraphId, paragraph.id)))));
		await tx.update(text_).set({ updatedAt: new Date() }).where(eq(text_.id, row.commentaryId));
		await syncCommentary(tx, row.commentaryId);
	});
	return { ok: true, commentaryId: row.commentaryId };
}

/**
 * The comments on a text that the requester may see, oldest first: all of them for the text's authors and editors,
 * their own commentary's for its authors and editors, and otherwise those marked public. A repressed commentary's
 * words are withheld as a text's are.
 * @param {string} textId
 * @param {App.Locals} locals
 * @returns {Promise<{ id: string, commentaryId: string, authors: string[], body: string, bodyId: string, distillates: import('#lib/server/distillates.js').Distillate[], createdAt: string, paragraphIds: string[], editable: boolean, public: boolean, markable: boolean }[] | null>} null when the requester can't read the text
 */
export async function listComments(textId, locals) {
	const uid = owner(locals);
	const s = await standing(uid, textId);
	if (!uid || !s?.read) return null;
	const rows = await db
		.select({ id: comment.id, commentaryId: comment.commentaryId, body: paragraph.body, open: paragraph.public, bodyId: paragraph.id, createdAt: comment.createdAt, paragraphId: commentParagraph.paragraphId, productionStatus: text_.productionStatus, visibility: text_.visibility })
		.from(comment)
		.innerJoin(text_, eq(text_.id, comment.commentaryId))
		.innerJoin(paragraph, eq(paragraph.id, comment.bodyParagraphId))
		.innerJoin(commentParagraph, eq(commentParagraph.commentId, comment.id))
		.where(eq(text_.commentaryOn, textId))
		.orderBy(asc(comment.createdAt), asc(comment.id));
	const mine = new Map((await db.select({ id: text_.id, author: sql`${ownedBy(uid)}`.mapWith(Boolean) }).from(text_).where(and(eq(text_.commentaryOn, textId), or(ownedBy(uid), editedBy(uid))))).map((t) => [t.id, t.author]));
	const seen = rows.filter((r) => mine.has(r.commentaryId) || s.author || s.editor || r.open);
	/** @type {Map<string, string[]>} commentary -> its authors */
	const names = new Map();
	/** @type {Map<string, Set<string>>} commentary -> its paragraphs in public memory */
	const memory = new Map();
	for (const id of new Set(seen.map((r) => r.commentaryId))) {
		names.set(id, await authorNames(id));
		memory.set(id, await lockedParagraphs(db, id));
	}
	/** @type {Map<string, { id: string, commentaryId: string, authors: string[], body: string, bodyId: string, distillates: import('#lib/server/distillates.js').Distillate[], createdAt: string, paragraphIds: string[], editable: boolean, public: boolean, markable: boolean }>} */
	const out = new Map();
	const distillates = await distillatesOf([...new Set(seen.map((r) => r.bodyId))], uid);
	for (const r of seen) {
		const c = out.get(r.id);
		if (c) {
			c.paragraphIds.push(r.paragraphId);
			continue;
		}
		const own = mine.has(r.commentaryId);
		const fixed = isPalimpsest(r) || !!memory.get(r.commentaryId)?.has(r.bodyId);
		const withheld = r.productionStatus === 'burned' || (r.productionStatus === 'recanted' && !own);
		out.set(r.id, { id: r.id, commentaryId: r.commentaryId, authors: names.get(r.commentaryId) ?? [], body: withheld ? `[${r.productionStatus}]` : r.body, bodyId: r.bodyId, distillates: withheld ? [] : (distillates.get(r.bodyId) ?? []), createdAt: r.createdAt.toISOString(), paragraphIds: [r.paragraphId], editable: own && !fixed, public: r.open, markable: !!mine.get(r.commentaryId) && !fixed });
	}
	return [...out.values()];
}
