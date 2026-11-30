import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';

/**
 * Which texts are held, so that they can't be deleted: those a bead stands for, in anybody's beadwork, and those with
 * a commentary (at any depth) that is held or has been recanted or burned, since deleting a text deletes its
 * commentaries. A held text can be recanted or burned instead.
 */

/** @typedef {Pick<typeof db, 'execute'>} Conn the database or a transaction */

/** every held text's id */
const HELD = sql`
	with recursive held(id) as (
		select bubbled_text_id from bead where bubbled_text_id is not null
		union
		select commentary_on from text where commentary_on is not null and production_status in ('recanted', 'burned')
		union
		select t.commentary_on from text t join held h on h.id = t.id where t.commentary_on is not null
	)
	select id from held`;

/** @param {Conn} [conn] @returns {Promise<Set<string>>} */
export async function heldTexts(conn = db) {
	const rows = /** @type {{ id: string }[]} */ (await conn.execute(HELD));
	return new Set([...rows].map((r) => r.id));
}

/** @param {string} id @param {Conn} [conn] */
export async function isHeld(id, conn = db) {
	const rows = await conn.execute(sql`select 1 from (${HELD}) h where h.id = ${id} limit 1`);
	return [...rows].length > 0;
}

/** whether a bead stands for the text itself @param {string} id @param {Conn} [conn] */
export async function isBubbled(id, conn = db) {
	const rows = await conn.execute(sql`select 1 from bead where bubbled_text_id = ${id} limit 1`);
	return [...rows].length > 0;
}

export const HELD_MESSAGE = "This text is a bead in a beadwork, so it can't be deleted. It can be recanted or burned.";
export const HELD_TAIL_MESSAGE = "A commentary on this text is a bead in a beadwork, or has been recanted or burned, so the text can't be deleted. It can be recanted or burned.";
