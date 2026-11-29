import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { text_, textItem } from '#lib/server/db/schema.js';

/**
 * A text's version goes up whenever its words or their arrangement change. A page saves its changes against the version
 * it read, so it can't write over words it hasn't seen. Everything that writes a text's content calls one of these, in
 * the transaction that writes, and before writing: raising the version holds the text's row until the write is done.
 */

/** @typedef {Pick<typeof import('#lib/server/db/index.js').db, 'select' | 'update'>} Conn the database or a transaction */

const CHUNK = 5000;

/** The new version, with no save to its name (see `text.last_save`). When the text was last changed is the caller's to set. */
const raised = {
	version: sql`${text_.version} + 1`,
	lastSave: null,
	updatedAt: sql`${text_.updatedAt}`
};

/**
 * @param {Conn} conn
 * @param {string} textId
 * @returns {Promise<number>} the text's new version
 */
export async function raiseVersion(conn, textId) {
	const [row] = await conn.update(text_).set(raised).where(eq(text_.id, textId)).returning({ version: text_.version });
	return row.version;
}

/**
 * Paragraphs or sections have been rewritten: every text that uses one of them has new words.
 * @param {Conn} conn
 * @param {typeof textItem.paragraphId | typeof textItem.sectionId} column which of the two `ids` are
 * @param {string[]} ids
 * @param {string} [except] a text whose version has been raised already
 */
export async function raiseVersionsUsing(conn, column, ids, except) {
	for (let k = 0; k < ids.length; k += CHUNK) {
		const using = conn.select({ id: textItem.textId }).from(textItem).where(inArray(column, ids.slice(k, k + CHUNK)));
		await conn.update(text_).set(raised).where(and(inArray(text_.id, using), except ? ne(text_.id, except) : undefined));
	}
}
