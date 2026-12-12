import { eq, and } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { persona, userPersona } from '#lib/server/db/schema.js';

export const SELF = 'self';

/** "self" is reserved: no other persona may take the name (any case, any spacing at the ends). */
export const isReservedName = (name) => name.trim().toLowerCase() === SELF;

/** The id of a user's "self" persona (null if none yet). */
export async function selfPersonaId(userId) {
	const [row] = await db
		.select({ id: userPersona.personaId })
		.from(userPersona)
		.where(and(eq(userPersona.userId, userId), eq(userPersona.isSelf, true)));
	return row?.id ?? null;
}

/**
 * The id of the persona a user's new texts and characters are assigned to: the default they picked, which until they
 * pick one is their "self" (null if they have none yet).
 */
export async function defaultPersonaId(userId) {
	const [row] = await db
		.select({ id: userPersona.personaId })
		.from(userPersona)
		.where(and(eq(userPersona.userId, userId), eq(userPersona.isDefault, true)));
	return row?.id ?? (await selfPersonaId(userId));
}

/**
 * Makes one of a user's personae their default. The user's "self" stays what it is; this only moves where new work goes.
 * @returns {Promise<boolean>} false if the persona is not one of theirs
 */
export async function setDefaultPersona(userId, personaId) {
	return db.transaction(async (tx) => {
		const [link] = await tx
			.select({ id: userPersona.personaId })
			.from(userPersona)
			.where(and(eq(userPersona.userId, userId), eq(userPersona.personaId, personaId)));
		if (!link) return false;
		await tx.update(userPersona).set({ isDefault: false }).where(and(eq(userPersona.userId, userId), eq(userPersona.isDefault, true)));
		await tx.update(userPersona).set({ isDefault: true }).where(and(eq(userPersona.userId, userId), eq(userPersona.personaId, personaId)));
		return true;
	});
}

/** Gives a user their "self" persona, which is also their default to begin with, unless they already have one. */
export async function ensureSelfPersona(userId) {
	await db.transaction(async (tx) => {
		const [existing] = await tx
			.select({ id: persona.id })
			.from(userPersona)
			.innerJoin(persona, eq(userPersona.personaId, persona.id))
			.where(and(eq(userPersona.userId, userId), eq(userPersona.isSelf, true)));
		if (existing) return;
		const [created] = await tx.insert(persona).values({ name: SELF, pseudonymous: false }).returning({ id: persona.id });
		await tx.insert(userPersona).values({ userId, personaId: created.id, isSelf: true, isDefault: true });
	});
}
