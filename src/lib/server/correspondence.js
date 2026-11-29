import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { correspondence, user } from '#lib/server/db/schema.js';

/**
 * Correspondence: one user asks another for it, and the other accepts or declines. Correspondents are told each
 * other's email address; nobody else is told one here. Either may end it.
 */

const { requesterId, recipientId, acceptedAt } = correspondence;

/** the row between two users, whichever of them asked */
const between = (/** @type {string} */ a, /** @type {string} */ b) => or(and(eq(requesterId, a), eq(recipientId, b)), and(eq(requesterId, b), eq(recipientId, a)));

/**
 * Where a user stands with everyone they correspond with, have asked, or are asked by, oldest first. `email` is the
 * other's, and null until the request is accepted.
 * @param {string} me
 * @returns {Promise<import('#lib/correspondence.js').Correspondence[]>}
 */
export async function correspondenceOf(me) {
	const rows = await db
		.select({ requesterId, acceptedAt, userId: user.id, name: user.name, email: user.email })
		.from(correspondence)
		.innerJoin(user, or(and(eq(requesterId, me), eq(user.id, recipientId)), and(eq(recipientId, me), eq(user.id, requesterId))))
		.where(or(eq(requesterId, me), eq(recipientId, me)))
		.orderBy(asc(correspondence.createdAt));
	return rows.map((r) => ({
		userId: r.userId,
		name: r.name,
		state: r.acceptedAt ? 'accepted' : r.requesterId === me ? 'sent' : 'received',
		email: r.acceptedAt ? r.email : null
	}));
}

/**
 * Ask a user to correspond. Where either has already asked the other, nothing changes. False when there is no such user
 * (or it is the one asking).
 * @param {string} me
 * @param {string} other
 */
export async function requestCorrespondence(me, other) {
	if (me === other) return false;
	const [found] = await db.select({ id: user.id }).from(user).where(eq(user.id, other));
	if (!found) return false;
	await db.insert(correspondence).values({ requesterId: me, recipientId: other }).onConflictDoNothing();
	return true;
}

/**
 * Take back a request that is still waiting. Once it has been accepted this changes nothing, so it never ends a
 * correspondence.
 * @param {string} me
 * @param {string} other
 */
export async function withdrawCorrespondence(me, other) {
	await db.delete(correspondence).where(and(eq(requesterId, me), eq(recipientId, other), isNull(acceptedAt)));
}

/**
 * Accept what another user has asked. False when they are not waiting for this user's answer.
 * @param {string} me
 * @param {string} other
 */
export async function acceptCorrespondence(me, other) {
	const accepted = await db
		.update(correspondence)
		.set({ acceptedAt: new Date() })
		.where(and(eq(requesterId, other), eq(recipientId, me), isNull(acceptedAt)))
		.returning({ id: requesterId });
	return accepted.length > 0;
}

/**
 * Decline a request, withdraw one, or end a correspondence.
 * @param {string} me
 * @param {string} other
 */
export async function endCorrespondence(me, other) {
	await db.delete(correspondence).where(between(me, other));
}
