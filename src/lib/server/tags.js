import { and, eq, inArray, min, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '#lib/server/db/index.js';
import {
	linkage,
	characterTag,
	character,
	personaCharacter,
	linkageTag,
	persona,
	personaTag,
	sectionTag,
	tag,
	tagMatchForm,
	tagSet,
	tagSetMember,
	tagSetTag,
	text_,
	textTag,
	user,
	userPersona
} from '#lib/server/db/schema.js';
import { editedBy, standing } from '#lib/server/access.js';
import { isLocked } from '#lib/textStatus.js';
import { ownedBy } from '#lib/server/ownership.js';
import { commentaryBy, ensureCommentary } from '#lib/server/texts.js';
import { cleanTagName, matchForm } from '#lib/tagNames.js';

/**
 * Tags (see db/schema.js). The rules kept here:
 * - there is one tag of each name: naming one that exists, however it is capitalized and whichever apostrophe is
 *   typed, uses it
 * - global sets come from imports alone; a user's personal set is whatever tags they have applied
 * - anyone may tag any text they can see. On a text of someone else's, their tags are a commentary on it: they are
 *   kept on that user's commentary, which the first tag makes if need be
 * - so the tags on a commentary describe the text it is on, never the commentary itself (which is tagged, like any
 *   text, from a commentary on it)
 * - personae are tagged by their owners alone, and so are characters (the owners of a character are the users of its personae); any owner of a piece of work may take a tag off it
 * - a beadwork's linkage is part of its content: whoever may change the beadwork tags it
 * - so is a section's essence and tags (`setSectionTags`): they are written with the text, by whoever may change it
 * - tags belong to nobody. One a user made is deleted as soon as it is on nothing, however that comes about (the
 *   database sees to it), and never while it is on anything; one we imported is never deleted
 * - a user is offered only tags from global sets, so never list the `tag` table to them otherwise
 * - what a user is told about a tag's use is their own use of it alone
 * - a personal tag that nobody else has put on anything may be renamed by the user who has; or, if they give it the
 *   name of another tag, that tag may be put in its place on all it is on
 */

/** what each user's personal set is called */
const PERSONAL_SET = 'My tags';

/** the kinds of work that can be tagged: where their tags are, and whether a user owns one */
const WORKS = {
	text: {
		table: textTag,
		column: textTag.textId,
		key: 'textId',
		owns: async (uid, id) => {
			const [row] = await db
				.select({ id: text_.id })
				.from(text_)
				.where(and(eq(text_.id, id), ownedBy(uid)));
			return !!row;
		}
	},
	linkage: {
		table: linkageTag,
		column: linkageTag.linkageId,
		key: 'linkageId',
		owns: async (uid, id) => {
			const [row] = await db
				.select({ type: text_.type, productionStatus: text_.productionStatus, visibility: text_.visibility })
				.from(linkage)
				.innerJoin(text_, eq(text_.id, linkage.textId))
				.where(and(eq(linkage.id, id), or(ownedBy(uid), editedBy(uid))));
			return !!row && !isLocked(row);
		}
	},
	persona: {
		table: personaTag,
		column: personaTag.personaId,
		key: 'personaId',
		owns: async (uid, id) => {
			const [row] = await db
				.select({ id: userPersona.personaId })
				.from(userPersona)
				.where(and(eq(userPersona.personaId, id), eq(userPersona.userId, uid)));
			return !!row;
		}
	},
	character: {
		table: characterTag,
		column: characterTag.characterId,
		key: 'characterId',
		owns: async (uid, id) => {
			const [row] = await db
				.select({ id: personaCharacter.characterId })
				.from(personaCharacter)
				.innerJoin(userPersona, eq(userPersona.personaId, personaCharacter.personaId))
				.where(and(eq(personaCharacter.characterId, id), eq(userPersona.userId, uid)))
				.limit(1);
			return !!row;
		}
	}
};

/**
 * Where a user's tags for a piece of work are kept: on the work itself if they own it. Anyone else's tags for a text
 * are kept on their commentary on it. (A private text of someone else's can't be seen, so it can't be tagged: the
 * commentary would even carry its title.)
 * @param {string} userId
 * @param {keyof typeof WORKS} kind
 * @param {string} workId
 * @returns {Promise<{ holder: string | null, referent?: { id: string, title: string } } | null>} null if they may not
 *   tag it. `holder` is what the tags are on (null = the commentary on `referent` that isn't made yet).
 */
export async function placeFor(userId, kind, workId) {
	if (await WORKS[kind].owns(userId, workId)) return { holder: workId };
	if (kind !== 'text') return null;
	const [referent] = await db
		.select({ id: text_.id, title: text_.title })
		.from(text_)
		.where(and(eq(text_.id, workId), eq(text_.visibility, 'public')));
	if (!referent) return null;
	return { holder: (await commentaryBy(db, userId, workId))?.id ?? null, referent };
}

/**
 * The id of the tag of this name, made only if nobody has named it yet: an existing one is used as it is, spelling
 * included.
 * @param {string} name
 * @param {Pick<typeof db, 'insert' | 'select'>} [conn] the database or a transaction
 * @returns {Promise<string | null>} null for a blank name
 */
async function tagNamed(name, conn = db) {
	const clean = cleanTagName(name);
	if (!clean) return null;
	await conn.insert(tag).values({ name: clean }).onConflictDoNothing();
	const [row] = await conn
		.select({ id: tag.id })
		.from(tag)
		.where(eq(tag.matchName, tagMatchForm(sql`${clean}::text`)));
	return row.id;
}

/** whether a tag is in a global set, or already in the user's personal one */
async function usable(userId, tagId) {
	const [row] = await db
		.select({ id: tagSetMember.tagId })
		.from(tagSetMember)
		.innerJoin(tagSet, eq(tagSet.id, tagSetMember.tagSetId))
		.where(
			and(eq(tagSetMember.tagId, tagId), or(eq(tagSet.kind, 'global'), eq(tagSet.ownerId, userId)))
		)
		.limit(1);
	return !!row;
}

/**
 * Applies a tag for a piece of work: one picked (`tagId`) or one typed (`name`). That puts it in the user's personal
 * set, which is made with their first tag. For someone else's text it also makes the user's commentary on it, if they
 * have none yet.
 * @param {string} userId
 * @param {keyof typeof WORKS} kind
 * @param {string} workId
 * @param {{ tagId?: string | null, name?: string }} choice
 * @returns {Promise<boolean>} false if they may not tag it, the name is blank or the tag isn't one they can pick
 */
export async function addTag(userId, kind, workId, { tagId = null, name = '' }) {
	// (all checked before any tag, set or commentary is made)
	const place = await placeFor(userId, kind, workId);
	if (!place) return false;
	if (tagId && !(await usable(userId, tagId))) return false;
	tagId ??= await tagNamed(name);
	if (!tagId) return false;
	const holder =
		place.holder ?? (await ensureCommentary(userId, /** @type {any} */ (place.referent)));
	await db
		.insert(tagSet)
		.values({ kind: 'personal', ownerId: userId, name: PERSONAL_SET })
		.onConflictDoNothing();
	const work = WORKS[kind];
	await db
		.insert(work.table)
		.values(/** @type {any} */ ({ [work.key]: holder, tagId, userId }))
		.onConflictDoNothing();
	return true;
}

/**
 * Takes a tag off: off the work for one of its owners, whichever of them put it there; for anyone else, off their
 * commentary on the text (which stays, even with nothing left in it).
 * @param {string} userId
 * @param {keyof typeof WORKS} kind
 * @param {string} workId
 * @param {string} tagId
 * @returns {Promise<boolean>} false if they may not tag the work
 */
export async function removeTag(userId, kind, workId, tagId) {
	const place = await placeFor(userId, kind, workId);
	if (!place) return false;
	const work = WORKS[kind];
	if (place.holder) {
		await db
			.delete(work.table)
			.where(and(eq(work.column, place.holder), eq(work.table.tagId, tagId)));
	}
	return true;
}

/**
 * The tags kept on a piece of work (for a commentary, those are about the text it is on), each once, and whether it is
 * in a global set. Who may see them is for the caller to decide.
 * @param {keyof typeof WORKS} kind
 * @param {string} workId
 * @returns {Promise<{ id: string, name: string, global: boolean }[]>}
 */
export function tagsOn(kind, workId) {
	const work = WORKS[kind];
	return db
		.select({
			id: tag.id,
			name: tag.name,
			global: sql`exists (select 1 from tag_set_tag m where m.tag_id = ${tag}.id)`.mapWith(Boolean)
		})
		.from(work.table)
		.innerJoin(tag, eq(tag.id, work.table.tagId))
		.where(eq(work.column, workId))
		.groupBy(tag.id)
		.orderBy(sql`lower(${tag.name})`);
}

/**
 * What `tagsOn` gives, for many pieces of work of one kind at once (a list's worth).
 * @param {keyof typeof WORKS} kind
 * @param {string[]} workIds
 * @returns {Promise<Map<string, { id: string, name: string, global: boolean }[]>>} work id -> its tags; no entry for
 *   work with none
 */
export async function tagsOnEach(kind, workIds) {
	/** @type {Map<string, { id: string, name: string, global: boolean }[]>} */
	const each = new Map();
	if (!workIds.length) return each;
	const work = WORKS[kind];
	const rows = await db
		.select({
			workId: work.column,
			id: tag.id,
			name: tag.name,
			global: sql`exists (select 1 from tag_set_tag m where m.tag_id = ${tag}.id)`.mapWith(Boolean)
		})
		.from(work.table)
		.innerJoin(tag, eq(tag.id, work.table.tagId))
		.where(inArray(work.column, workIds))
		.groupBy(work.column, tag.id)
		.orderBy(sql`lower(${tag.name})`);
	for (const { workId, ...row } of rows) {
		const list = each.get(workId);
		if (list) list.push(row);
		else each.set(workId, [row]);
	}
	return each;
}

/**
 * In place of a user's id, where tags in use are looked up: whoever put them there. For the admin page.
 */
const EVERYONE = Symbol('everyone');
/** Like `EVERYONE`, but leaving private texts out altogether. For the search page. */
const IN_PUBLIC = Symbol('in public');

/** @typedef {string | typeof EVERYONE | typeof IN_PUBLIC} Tagger */

/** whether the uses looked up are everybody's, not one user's */
const anyones = (/** @type {Tagger} */ who) => who === EVERYONE || who === IN_PUBLIC;

/** a condition on a table of tag links: those put there by whom (in public: those on a public text, and every persona's) */
const putBy = (/** @type {typeof textTag | typeof personaTag | typeof linkageTag | typeof sectionTag | typeof characterTag} */ table, /** @type {Tagger} */ who) => {
	if (who === IN_PUBLIC) {
		if (table === textTag) return sql`${textTag.textId} in (select id from text where visibility = 'public')`;
		// (a recanted or burned text's linkages are among the words it withholds)
		if (table === linkageTag) return sql`${linkageTag.linkageId} in (select l.id from linkage l join text t on t.id = l.text_id where t.visibility = 'public' and t.production_status not in ('recanted', 'burned'))`;
		if (table === sectionTag) return sql`${sectionTag.sectionId} in (select i.section_id from text_item i join text t on t.id = i.text_id where t.visibility = 'public' and t.production_status not in ('recanted', 'burned'))`;
		// (a character is public as far as it appears in a public text that isn't withheld)
		if (table === characterTag) return sql`${characterTag.characterId} in (select c.character_id from character_text c join text t on t.id = c.text_id where t.visibility = 'public' and t.production_status not in ('recanted', 'burned'))`;
		return undefined;
	}
	return who === EVERYONE ? undefined : eq(table.userId, who);
};

/**
 * The texts a user has put each of their tags on, each once, and whether each is a commentary. A tag kept on a
 * commentary is on the text that commentary is on.
 * @param {Tagger} who
 * @param {string} [tagId] only this tag's
 */
function textsTagged(who, tagId) {
	const referent = alias(text_, 'referent');
	return db
		.selectDistinct({
			tagId: textTag.tagId,
			textId: sql`coalesce(${referent.id}, ${text_.id})`.mapWith(String),
			commentary: sql`coalesce(${referent.type}, ${text_.type}) = 'commentary'`.mapWith(Boolean)
		})
		.from(textTag)
		.innerJoin(text_, eq(text_.id, textTag.textId))
		.leftJoin(referent, eq(referent.id, text_.commentaryOn))
		.where(and(putBy(textTag, who), tagId ? eq(textTag.tagId, tagId) : undefined));
}

/**
 * The personae a user has put each of their tags on, by name: only those still theirs. For everyone, every tagged
 * persona, each once, a "self" named as its user.
 * @param {Tagger} who
 * @param {string} [tagId] only this tag's
 * @returns {Promise<{ tagId: string, id: string, name: string }[]>}
 */
async function personaeTagged(who, tagId) {
	if (anyones(who)) {
		const rows = await db
			.selectDistinct({
				tagId: personaTag.tagId,
				id: persona.id,
				name: sql`coalesce(nullif(${user.name}, ''), ${persona.name})`.mapWith(String)
			})
			.from(personaTag)
			.innerJoin(persona, eq(persona.id, personaTag.personaId))
			.leftJoin(userPersona, and(eq(userPersona.personaId, persona.id), eq(userPersona.isSelf, true)))
			.leftJoin(user, eq(user.id, userPersona.userId))
			.where(tagId ? eq(personaTag.tagId, tagId) : undefined);
		return rows.sort((a, b) => a.name.localeCompare(b.name));
	}
	return db
		.select({ tagId: personaTag.tagId, id: persona.id, name: persona.name })
		.from(personaTag)
		.innerJoin(persona, eq(persona.id, personaTag.personaId))
		.innerJoin(
			userPersona,
			and(eq(userPersona.personaId, persona.id), eq(userPersona.userId, /** @type {string} */ (who)))
		)
		.where(and(putBy(personaTag, who), tagId ? eq(personaTag.tagId, tagId) : undefined))
		.orderBy(sql`lower(${persona.name})`);
}

/**
 * The characters a user has put each of their tags on, by name (for everyone: every tagged character, each once).
 * @param {Tagger} who
 * @param {string} [tagId] only this tag's
 * @returns {Promise<{ tagId: string, id: string, name: string }[]>}
 */
async function charactersTagged(who, tagId) {
	const rows = await db
		.selectDistinct({ tagId: characterTag.tagId, id: character.id, name: character.name })
		.from(characterTag)
		.innerJoin(character, eq(character.id, characterTag.characterId))
		.where(and(putBy(characterTag, who), tagId ? eq(characterTag.tagId, tagId) : undefined));
	return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** a condition on the `tag` table: the user has put the tag on something (for everyone: anyone has) */
const usedBy = (/** @type {Tagger} */ who) =>
	sql`exists (select 1 from ${textTag} where ${and(eq(textTag.tagId, tag.id), putBy(textTag, who))}
		union all
		select 1 from ${personaTag} where ${and(eq(personaTag.tagId, tag.id), putBy(personaTag, who))}
		union all
		select 1 from ${linkageTag} where ${and(eq(linkageTag.tagId, tag.id), putBy(linkageTag, who))}
		union all
		select 1 from ${sectionTag} where ${and(eq(sectionTag.tagId, tag.id), putBy(sectionTag, who))}
		union all
		select 1 from ${characterTag} where ${and(eq(characterTag.tagId, tag.id), putBy(characterTag, who))})`;

/**
 * A condition on the `tag` table: the user may rename the tag. It is one of theirs, not from any global set (nor ever
 * imported), and nobody else has put it on anything (a use left by a deleted account counts as someone else's).
 * @param {string} userId
 */
const renamableBy = (userId) =>
	and(
		eq(tag.imported, false),
		usedBy(userId),
		sql`not exists (select 1 from ${tagSetTag} where ${tagSetTag.tagId} = ${tag}.id)`,
		sql`not exists (select 1 from ${textTag}
				where ${textTag.tagId} = ${tag}.id and ${textTag.userId} is distinct from ${userId}
			union all
			select 1 from ${personaTag}
				where ${personaTag.tagId} = ${tag}.id and ${personaTag.userId} is distinct from ${userId}
			union all
			select 1 from ${linkageTag}
				where ${linkageTag.tagId} = ${tag}.id and ${linkageTag.userId} is distinct from ${userId}
			union all
			select 1 from ${sectionTag}
				where ${sectionTag.tagId} = ${tag}.id and ${sectionTag.userId} is distinct from ${userId}
			union all
			select 1 from ${characterTag}
				where ${characterTag.tagId} = ${tag}.id and ${characterTag.userId} is distinct from ${userId})`
	);

/**
 * Renames a user's tag, where they may. There is still one tag of each name, so it can't take the name of another tag
 * (see `useInstead`); the same name differently capitalized is a rename like any other.
 * @param {string} userId
 * @param {string} tagId
 * @param {string} name
 * @returns {Promise<'renamed' | 'blank' | 'taken' | 'refused'>}
 */
export async function renameTag(userId, tagId, name) {
	const clean = cleanTagName(name);
	if (!clean) return 'blank';
	try {
		// (one statement, so the tag can't come to be someone else's between the check and the change)
		const renamed = await db
			.update(tag)
			.set({ name: clean })
			.where(and(eq(tag.id, tagId), renamableBy(userId)))
			.returning({ id: tag.id });
		return renamed.length ? 'renamed' : 'refused';
	} catch (error) {
		// another tag has the name (the unique index on `match_name`)
		if (/** @type {any} */ (error).cause?.code === '23505') return 'taken';
		throw error;
	}
}

/**
 * The tag of this name, however it is capitalized, and the global sets it is in.
 * @param {string} name
 * @returns {Promise<{ id: string, name: string, sets: string[] } | null>}
 */
export async function tagCalled(name) {
	const [found] = await db
		.select({ id: tag.id, name: tag.name })
		.from(tag)
		.where(eq(tag.matchName, tagMatchForm(sql`${cleanTagName(name)}::text`)));
	if (!found) return null;
	const sets = await db
		.select({ name: tagSet.name })
		.from(tagSetTag)
		.innerJoin(tagSet, eq(tagSet.id, tagSetTag.tagSetId))
		.where(and(eq(tagSetTag.tagId, found.id), eq(tagSet.kind, 'global')))
		.orderBy(tagSet.name);
	return { ...found, sets: sets.map((s) => s.name) };
}

/**
 * Puts an existing tag in place of one the user may rename, on everything that one is on, which leaves it on nothing
 * (so the database deletes it). This is for a user who renames their tag to the other's name, so the other must be of
 * the name given.
 * @param {string} userId
 * @param {string} tagId the tag being replaced
 * @param {string} otherId the tag to use
 * @param {string} name
 * @returns {Promise<'replaced' | 'refused' | 'gone'>} 'gone' if there is no such other tag of that name
 */
export function useInstead(userId, tagId, otherId, name) {
	return db.transaction(async (tx) => {
		// (locked first, so nobody else can put it on anything between the check and the change)
		await tx.select({ id: tag.id }).from(tag).where(eq(tag.id, tagId)).for('update');
		const [mine] = await tx
			.select({ id: tag.id })
			.from(tag)
			.where(and(eq(tag.id, tagId), renamableBy(userId)));
		if (!mine) return 'refused';
		const [other] = await tx
			.select({ id: tag.id })
			.from(tag)
			.where(
				and(eq(tag.id, otherId), eq(tag.matchName, tagMatchForm(sql`${cleanTagName(name)}::text`)))
			)
			.for('key share');
		if (!other || otherId === tagId) return 'gone';
		for (const table of [textTag, personaTag, linkageTag, sectionTag, characterTag]) {
			const uses = and(eq(table.tagId, tagId), eq(table.userId, userId));
			const rows = await tx.select().from(table).where(uses);
			if (!rows.length) continue;
			// (where the other tag is there already, it stays as it is)
			await tx
				.insert(table)
				.values(/** @type {any} */ (rows.map((row) => ({ ...row, tagId: otherId }))))
				.onConflictDoNothing();
			await tx.delete(table).where(uses);
		}
		return 'replaced';
	});
}

/**
 * Every tag a user has put on anything, by name: the texts (commentaries apart) and personae they have put it on,
 * and the global sets it is in (none = a personal tag).
 * @param {string} userId
 * @returns {Promise<import('#lib/tagList.js').ListedTag[]>}
 */
export function tagsUsedBy(userId) {
	return listTags(userId);
}

/** What `tagsUsedBy` gives, for the tags anyone has put on anything, with everyone's uses of them. For the admin page. */
export function tagsInUse() {
	return listTags(EVERYONE);
}

/** What `tagsInUse` gives, as though there were no private texts. For the search page. */
export function tagsInPublicUse() {
	return listTags(IN_PUBLIC);
}

/**
 * @param {Tagger} who
 * @returns {Promise<import('#lib/tagList.js').ListedTag[]>}
 */
async function listTags(who) {
	const used = await db
		.select({ id: tag.id, name: tag.name })
		.from(tag)
		.where(usedBy(who))
		.orderBy(sql`lower(${tag.name})`);
	if (!used.length) return [];
	const listed = await db
		.select({ tagId: tagSetTag.tagId, set: tagSet.name })
		.from(tagSetTag)
		.innerJoin(tagSet, eq(tagSet.id, tagSetTag.tagSetId))
		.where(
			and(
				eq(tagSet.kind, 'global'),
				inArray(
					tagSetTag.tagId,
					used.map((t) => t.id)
				)
			)
		)
		.orderBy(tagSet.name);
	const sets = Map.groupBy(listed, (row) => row.tagId);
	const texts = Map.groupBy(await textsTagged(who), (row) => row.tagId);
	const personae = Map.groupBy(await personaeTagged(who), (row) => row.tagId);
	const characters = Map.groupBy(await charactersTagged(who), (row) => row.tagId);
	/** the tag's texts that are, or aren't, commentaries */
	const ids = (/** @type {string} */ id, /** @type {boolean} */ commentary) =>
		texts
			.get(id)
			?.filter((row) => row.commentary === commentary)
			.map((row) => row.textId) ?? [];
	return used.map((t) => ({
		...t,
		textIds: ids(t.id, false),
		commentaryIds: ids(t.id, true),
		personaIds: personae.get(t.id)?.map((row) => row.id) ?? [],
		characterIds: characters.get(t.id)?.map((row) => row.id) ?? [],
		sets: sets.get(t.id)?.map((row) => row.set) ?? []
	}));
}

/**
 * Everything about one of the tags a user has used: its own properties, what each global set says of it, and the
 * texts, commentaries and personae they have put it on. A text or commentary they may no longer read is counted, but
 * nothing else about it is told.
 * @param {string} userId
 * @param {string} tagId
 * @returns {Promise<null | {
 *   id: string, name: string, imported: boolean, createdAt: string, firstUsed: string, editable: boolean,
 *   sets: { id: string, name: string, description: string | null, version: string | null, sourceUrl: string | null,
 *     licenseUrl: string | null, attribution: string | null, code: string | null, broader: string | null,
 *     notes: string | null, records: Record<string, unknown>[] | null }[],
 *   texts: ({ id: string, title: string, productionStatus: string, visibility: string } | null)[],
 *   commentaries: ({ id: string, title: string, productionStatus: string, visibility: string } | null)[],
 *   personae: { id: string, name: string }[],
 *   characters: { id: string, name: string }[]
 * }>} null if the user has not used the tag
 */
export function usedTag(userId, tagId) {
	return tagDetail(userId, tagId);
}

/**
 * What `usedTag` gives, for a tag anyone has used: everyone's uses of it, every text named, and no renaming.
 * (`firstUsed` is when anyone first used it.) For the admin page.
 * @param {string} tagId
 */
export function tagInUse(tagId) {
	return tagDetail(EVERYONE, tagId);
}

/**
 * What `tagInUse` gives, as though there were no private texts: null for a tag used on nothing else. For the search page.
 * @param {string} tagId
 */
export function tagInPublicUse(tagId) {
	return tagDetail(IN_PUBLIC, tagId);
}

/**
 * @param {Tagger} who
 * @param {string} tagId
 * @returns {ReturnType<typeof usedTag>}
 */
async function tagDetail(who, tagId) {
	const [row] = await db
		.select({ id: tag.id, name: tag.name, imported: tag.imported, createdAt: tag.createdAt })
		.from(tag)
		.where(and(eq(tag.id, tagId), usedBy(who)));
	if (!row) return null;
	const first = await Promise.all(
		[textTag, personaTag, linkageTag, sectionTag, characterTag].map(async (table) => {
			const [{ at }] = await db
				.select({ at: min(table.createdAt) })
				.from(table)
				.where(and(eq(table.tagId, tagId), putBy(table, who)));
			return at;
		})
	);
	const [editable] =
		anyones(who)
			? []
			: await db
					.select({ id: tag.id })
					.from(tag)
					.where(and(eq(tag.id, tagId), renamableBy(/** @type {string} */ (who))));
	const broader = alias(tag, 'broader');
	const sets = await db
		.select({
			id: tagSet.id,
			name: tagSet.name,
			description: tagSet.description,
			version: tagSet.version,
			sourceUrl: tagSet.sourceUrl,
			licenseUrl: tagSet.licenseUrl,
			attribution: tagSet.attribution,
			code: tagSetTag.code,
			broader: broader.name,
			notes: tagSetTag.notes,
			records: tagSetTag.records
		})
		.from(tagSetTag)
		.innerJoin(tagSet, eq(tagSet.id, tagSetTag.tagSetId))
		.leftJoin(broader, eq(broader.id, tagSetTag.parentTagId))
		.where(and(eq(tagSetTag.tagId, tagId), eq(tagSet.kind, 'global')))
		.orderBy(tagSet.name);
	const texts = await Promise.all(
		(await textsTagged(who, tagId)).map(async ({ textId, commentary }) => {
			let found;
			if (anyones(who)) [found] = await db.select().from(text_).where(eq(text_.id, textId));
			else {
				const s = await standing(/** @type {string} */ (who), textId);
				if (s?.read) found = s.row;
			}
			if (!found) return { commentary, text: null };
			const { id, title, productionStatus, visibility } = found;
			return { commentary, text: { id, title, productionStatus, visibility } };
		})
	);
	// by title, with those that can't be named last
	texts.sort(({ text: a }, { text: b }) =>
		a && b ? a.title.localeCompare(b.title) : a ? -1 : b ? 1 : 0
	);
	/** those that are, or aren't, commentaries */
	const those = (/** @type {boolean} */ commentary) =>
		texts.filter((t) => t.commentary === commentary).map((t) => t.text);
	return {
		...row,
		createdAt: row.createdAt.toISOString(),
		firstUsed: new Date(Math.min(...first.filter((at) => at !== null).map(Number))).toISOString(),
		editable: !!editable,
		sets: /** @type {any} */ (sets),
		texts: those(false),
		commentaries: those(true),
		personae: (await personaeTagged(who, tagId)).map(({ id, name }) => ({ id, name })),
		characters: (await charactersTagged(who, tagId)).map(({ id, name }) => ({ id, name }))
	};
}

/** The credits and licences of the global sets, each once, to show wherever their tags are offered. */
export function globalCredits() {
	return db
		.selectDistinct({ attribution: tagSet.attribution, licenseUrl: tagSet.licenseUrl })
		.from(tagSet)
		.where(eq(tagSet.kind, 'global'))
		.orderBy(tagSet.attribution);
}

/** the part of a set's notes that lists other names for what a tag covers (Thema's wording) */
const ALSO_COVERS = 'Also class here:(.*?)(?=Use |Prefer|See also|DO NOT|Equivalent|$)';
/** how alike (0 to 1) a heading and what is typed must be to be offered despite their differences */
const ALIKE = 0.45;

/**
 * Tags in the global sets that might serve in place of what a user is typing, best first: the same name; names that
 * begin with it; names with a word beginning with each word typed; names spelled nearly like it; and tags whose set
 * lists the words among the other things they cover. Only global sets are searched, so nobody's own words show.
 * Needs the database's `pg_trgm` extension (the import script adds it).
 * @param {string} query
 * @returns {Promise<{ id: string, name: string, set: string, broader: string | null, covers: string | null }[]>}
 */
export async function searchGlobalTags(query, limit = 8) {
	const typed = matchForm(cleanTagName(query)).slice(0, 100);
	const words = typed.match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
	if (typed.length < 2 || !words.length) return [];

	/** @param {string[]} patterns */
	const all = (patterns) =>
		sql`all (array[${sql.join(
			patterns.map((p) => sql`${p}`),
			sql`, `
		)}]::text[])`;
	const inName = all(words.map((w) => `\\m${w}`));
	// (short words must be whole there, or they would match half of any note)
	const inNotes = all(words.map((w) => (w.length < 3 ? `\\m${w}\\M` : `\\m${w}`)));
	const alike = sql`greatest(similarity(t.match_name, ${typed}), 0.9 * word_similarity(${typed}, t.match_name))`;

	const rows = await db.execute(sql`
		select * from (
			select distinct on (t.id) t.id, t.name, s.name as set, broader.name as broader, c.also, c.score
			from tag t
			join tag_set_tag m on m.tag_id = t.id
			join tag_set s on s.id = m.tag_set_id and s.kind = 'global'
			left join tag broader on broader.id = m.parent_tag_id
			-- (picking the list out of a note is slow, so only notes that hold the words at all are opened)
			cross join lateral (select case when ${typed.length >= 3} and ${tagMatchForm(sql`m.notes`)} ~ ${inNotes}
				then substring(m.notes from ${ALSO_COVERS}) end as also) a
			cross join lateral (select a.also, case
				when t.match_name = ${typed} then 100
				when starts_with(t.match_name, ${typed}) then 90
				when t.match_name ~ ${inName} then 80
				when ${alike} >= ${ALIKE} then 40 + 30 * ${alike}
				when ${tagMatchForm(sql`a.also`)} ~ ${inNotes} then 35
				else 0 end as score) c
			order by t.id, c.score desc
		) found
		where score > 0
		order by score desc, length(name), name
		limit ${limit}`);

	return [...rows].map((r) => {
		const row = /** @type {any} */ (r);
		// when it was found by something it covers, say which
		const covers =
			Number(row.score) === 35
				? (row.also
						.split(/[,.;]/)
						.map((/** @type {string} */ p) => p.trim())
						.find((/** @type {string} */ p) => matchForm(p).includes(words[0])) ?? null)
				: null;
		return { id: row.id, name: row.name, set: row.set, broader: row.broader, covers };
	});
}

/**
 * Make the tags on sections what the names given say: each section's tags are those names (one tag of each name, made if
 * need be), put there by `userId`; any other tag it had comes off. Written with the text, inside its transaction.
 * @param {Pick<typeof db, 'insert' | 'select' | 'delete'>} tx
 * @param {string} userId
 * @param {Map<string, string[]>} named section id -> the names of its tags
 */
export async function setSectionTags(tx, userId, named) {
	for (const [sectionId, names] of named) {
		/** @type {Set<string>} */
		const want = new Set();
		for (const name of names) {
			const id = await tagNamed(name, tx);
			if (id) want.add(id);
		}
		const had = await tx.select({ tagId: sectionTag.tagId }).from(sectionTag).where(eq(sectionTag.sectionId, sectionId));
		const haveIds = new Set(had.map((r) => r.tagId));
		const add = [...want].filter((id) => !haveIds.has(id));
		const drop = [...haveIds].filter((id) => !want.has(id));
		if (add.length) await tx.insert(sectionTag).values(add.map((tagId) => ({ sectionId, tagId, userId }))).onConflictDoNothing();
		if (drop.length) await tx.delete(sectionTag).where(and(eq(sectionTag.sectionId, sectionId), inArray(sectionTag.tagId, drop)));
	}
}

/**
 * The names of the tags on each of these sections.
 * @param {Pick<typeof db, 'select'>} conn
 * @param {string[]} sectionIds
 * @returns {Promise<Map<string, string[]>>} section id -> names, in alphabetical order; no entry for one with none
 */
export async function sectionTagNames(conn, sectionIds) {
	/** @type {Map<string, string[]>} */
	const each = new Map();
	if (!sectionIds.length) return each;
	const rows = await conn
		.select({ sectionId: sectionTag.sectionId, name: tag.name })
		.from(sectionTag)
		.innerJoin(tag, eq(tag.id, sectionTag.tagId))
		.where(inArray(sectionTag.sectionId, sectionIds))
		.groupBy(sectionTag.sectionId, tag.name)
		.orderBy(sql`lower(${tag.name})`);
	for (const { sectionId, name } of rows) {
		const list = each.get(sectionId);
		if (list) list.push(name);
		else each.set(sectionId, [name]);
	}
	return each;
}
