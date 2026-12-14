import { and, asc, count, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { attribute, attributeSet, characterAttributeSet, characterAttributeValue, personaCharacter, userPersona } from '#lib/server/db/schema.js';
import { checkAttribute, checkValue } from '#lib/attributes.js';
import { LIMITS } from '#lib/limits.js';

/**
 * Attribute sets (see the schema): a user sees their own and the stock ones. Every function returns `{ error }` for
 * something the user did wrong (not found, or not theirs, is the same answer), or what it made.
 */

const NOT_FOUND = { error: 'Not found.' };

/** @param {unknown} name @param {unknown} description @returns {{ error: string } | { name: string, description: string | null }} */
function checkSet(name, description) {
	const n = String(name ?? '').trim();
	const d = String(description ?? '').trim();
	if (!n) return { error: 'A set needs a name.' };
	if (n.length > LIMITS.name) return { error: `A name can be at most ${LIMITS.name} characters.` };
	if (d.replace(/\r\n/g, '\n').length > LIMITS.setDescription) return { error: `A description can be at most ${LIMITS.setDescription.toLocaleString('en-US')} characters.` };
	return { name: n, description: d || null };
}

/** A set the user may see (theirs or stock): its row, or undefined. */
async function visibleSet(/** @type {string} */ userId, /** @type {string} */ id) {
	const [row] = await db.select().from(attributeSet).where(and(eq(attributeSet.id, id), or(eq(attributeSet.ownerId, userId), eq(attributeSet.stock, true))));
	return row;
}

/** A set the user may change (their own, never stock): its row, or undefined. */
async function ownSet(/** @type {string} */ userId, /** @type {string} */ id) {
	const [row] = await db.select().from(attributeSet).where(and(eq(attributeSet.id, id), eq(attributeSet.ownerId, userId), eq(attributeSet.stock, false)));
	return row;
}

/** Whether the user may change a character: they hold one of its personae. */
export async function mayChangeCharacter(/** @type {string} */ userId, /** @type {string} */ characterId) {
	const [row] = await db
		.select({ id: personaCharacter.characterId })
		.from(personaCharacter)
		.innerJoin(userPersona, eq(userPersona.personaId, personaCharacter.personaId))
		.where(and(eq(personaCharacter.characterId, characterId), eq(userPersona.userId, userId)))
		.limit(1);
	return !!row;
}

/** The sets a user sees, stock first, each with its attributes in order and how many characters have it. */
export async function setsFor(/** @type {string} */ userId) {
	const sets = await db
		.select()
		.from(attributeSet)
		.where(or(eq(attributeSet.ownerId, userId), eq(attributeSet.stock, true)))
		.orderBy(sql`${attributeSet.stock} desc`, asc(attributeSet.name));
	const ids = sets.map((s) => s.id);
	if (!ids.length) return [];
	const attributes = await db.select().from(attribute).where(inArray(attribute.setId, ids)).orderBy(asc(attribute.position), asc(attribute.name));
	const used = await db
		.select({ setId: characterAttributeSet.setId, n: count() })
		.from(characterAttributeSet)
		.where(inArray(characterAttributeSet.setId, ids))
		.groupBy(characterAttributeSet.setId);
	return sets.map((s) => ({
		id: s.id,
		name: s.name,
		description: s.description,
		stock: s.stock,
		source: s.source,
		licence: s.licence,
		credit: s.credit,
		mine: s.ownerId === userId && !s.stock,
		characters: used.find((u) => u.setId === s.id)?.n ?? 0,
		attributes: attributes
			.filter((a) => a.setId === s.id)
			.map((a) => ({ id: a.id, name: a.name, description: a.description, kind: a.kind, minimum: a.minimum, maximum: a.maximum }))
	}));
}

/**
 * For each character: the sets it is in and its values, by attribute id.
 * @param {string[]} characterIds
 */
export async function assignmentsOf(characterIds) {
	/** @type {Map<string, { setIds: string[], values: Record<string, { number: number | null, maximum: number | null, flag: boolean | null, text: string | null }> }>} */
	const by = new Map(characterIds.map((id) => [id, { setIds: [], values: {} }]));
	if (!characterIds.length) return by;
	for (const r of await db.select().from(characterAttributeSet).where(inArray(characterAttributeSet.characterId, characterIds))) by.get(r.characterId)?.setIds.push(r.setId);
	for (const r of await db.select().from(characterAttributeValue).where(inArray(characterAttributeValue.characterId, characterIds))) {
		const held = by.get(r.characterId);
		if (held) held.values[r.attributeId] = { number: r.number, maximum: r.maximum, flag: r.flag, text: r.text };
	}
	return by;
}

export async function createSet(/** @type {string} */ userId, /** @type {unknown} */ name, /** @type {unknown} */ description) {
	const checked = checkSet(name, description);
	if ('error' in checked) return checked;
	const [row] = await db.insert(attributeSet).values({ ownerId: userId, ...checked }).returning({ id: attributeSet.id });
	return { id: row.id };
}

export async function updateSet(/** @type {string} */ userId, /** @type {string} */ id, /** @type {unknown} */ name, /** @type {unknown} */ description) {
	if (!(await ownSet(userId, id))) return NOT_FOUND;
	const checked = checkSet(name, description);
	if ('error' in checked) return checked;
	await db.update(attributeSet).set(checked).where(eq(attributeSet.id, id));
	return { id };
}

/** Deleting a set that characters still have is refused: take it off them first. */
export async function deleteSet(/** @type {string} */ userId, /** @type {string} */ id) {
	if (!(await ownSet(userId, id))) return NOT_FOUND;
	const [{ n }] = await db.select({ n: count() }).from(characterAttributeSet).where(eq(characterAttributeSet.setId, id));
	if (n) return { error: `${n === 1 ? 'A character has' : `${n} characters have`} this set. Take the set off ${n === 1 ? 'that character' : 'those characters'} first.` };
	await db.delete(attributeSet).where(eq(attributeSet.id, id));
	return { id };
}

/** A copy of a set (stock or one's own) as a new set of one's own; the credit goes with it. */
export async function copySet(/** @type {string} */ userId, /** @type {string} */ id) {
	const set = await visibleSet(userId, id);
	if (!set) return NOT_FOUND;
	return db.transaction(async (tx) => {
		const [made] = await tx
			.insert(attributeSet)
			.values({ ownerId: userId, name: `${set.name} (copy)`.slice(0, LIMITS.name), description: set.description, source: set.source, licence: set.licence, credit: set.credit })
			.returning({ id: attributeSet.id });
		const attrs = await tx.select().from(attribute).where(eq(attribute.setId, id)).orderBy(asc(attribute.position));
		if (attrs.length) await tx.insert(attribute).values(attrs.map((a) => ({ setId: made.id, name: a.name, description: a.description, kind: a.kind, minimum: a.minimum, maximum: a.maximum, position: a.position })));
		return { id: made.id };
	});
}

/** Adds an attribute to one of the user's sets, or changes it when `id` is given. */
export async function saveAttribute(/** @type {string} */ userId, /** @type {string} */ setId, /** @type {string} */ id, /** @type {Parameters<typeof checkAttribute>[0]} */ input) {
	if (!(await ownSet(userId, setId))) return NOT_FOUND;
	const checked = checkAttribute(input);
	if ('error' in checked) return checked;
	if (id) {
		const [mine] = await db.select({ id: attribute.id, kind: attribute.kind }).from(attribute).where(and(eq(attribute.id, id), eq(attribute.setId, setId)));
		if (!mine) return NOT_FOUND;
		await db.transaction(async (tx) => {
			await tx.update(attribute).set(checked.value).where(eq(attribute.id, id));
			// values of another kind mean nothing now
			if (mine.kind !== checked.value.kind) await tx.delete(characterAttributeValue).where(eq(characterAttributeValue.attributeId, id));
		});
		return { id };
	}
	const [{ next }] = await db.select({ next: sql`coalesce(max(${attribute.position}), -1) + 1`.mapWith(Number) }).from(attribute).where(eq(attribute.setId, setId));
	const [row] = await db.insert(attribute).values({ setId, position: next, ...checked.value }).returning({ id: attribute.id });
	return { id: row.id };
}

/** Deleting an attribute deletes its values on every character. */
export async function deleteAttribute(/** @type {string} */ userId, /** @type {string} */ id) {
	const [row] = await db.select({ setId: attribute.setId }).from(attribute).where(eq(attribute.id, id));
	if (!row || !(await ownSet(userId, row.setId))) return NOT_FOUND;
	await db.delete(attribute).where(eq(attribute.id, id));
	return { id };
}

export async function assignSet(/** @type {string} */ userId, /** @type {string} */ characterId, /** @type {string} */ setId) {
	if (!(await mayChangeCharacter(userId, characterId)) || !(await visibleSet(userId, setId))) return NOT_FOUND;
	await db.insert(characterAttributeSet).values({ characterId, setId }).onConflictDoNothing();
	return { id: setId };
}

/** Takes a set off a character, deleting the values it held. */
export async function unassignSet(/** @type {string} */ userId, /** @type {string} */ characterId, /** @type {string} */ setId) {
	if (!(await mayChangeCharacter(userId, characterId))) return NOT_FOUND;
	await db.transaction(async (tx) => {
		const attrs = await tx.select({ id: attribute.id }).from(attribute).where(eq(attribute.setId, setId));
		if (attrs.length) await tx.delete(characterAttributeValue).where(and(eq(characterAttributeValue.characterId, characterId), inArray(characterAttributeValue.attributeId, attrs.map((a) => a.id))));
		await tx.delete(characterAttributeSet).where(and(eq(characterAttributeSet.characterId, characterId), eq(characterAttributeSet.setId, setId)));
	});
	return { id: setId };
}

/** Sets a character's value for an attribute of a set it has; an empty value is no value. */
export async function saveValue(/** @type {string} */ userId, /** @type {string} */ characterId, /** @type {string} */ attributeId, /** @type {Parameters<typeof checkValue>[1]} */ input) {
	if (!(await mayChangeCharacter(userId, characterId))) return NOT_FOUND;
	const [attr] = await db
		.select({ id: attribute.id, kind: attribute.kind, minimum: attribute.minimum, maximum: attribute.maximum })
		.from(attribute)
		.innerJoin(characterAttributeSet, and(eq(characterAttributeSet.setId, attribute.setId), eq(characterAttributeSet.characterId, characterId)))
		.where(eq(attribute.id, attributeId));
	if (!attr) return NOT_FOUND;
	const checked = checkValue(attr, input);
	if ('error' in checked) return checked;
	await db
		.insert(characterAttributeValue)
		.values({ characterId, attributeId, ...checked.value })
		.onConflictDoUpdate({ target: [characterAttributeValue.characterId, characterAttributeValue.attributeId], set: checked.value });
	return { id: attributeId };
}
