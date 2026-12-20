import { and, eq, inArray, isNotNull, notExists, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { paragraph, paragraphAssignment, textAuthor, textEditor, textItem, userPersona } from '#lib/server/db/schema.js';
import { mayChange } from '#lib/paragraphLock.js';
import { UUID, standing } from '#lib/server/access.js';
import { namePersonae } from '#lib/server/circulation.js';

/**
 * Who a paragraph is assigned to, and what locking it means.
 *
 * Whoever writes a paragraph is assigned to it as an author. An editor of a paragraph must be an editor of a text that
 * holds it. While a paragraph is locked only its assigned authors and editors may change its words (a paragraph is
 * shared by every text that holds it, so the lock goes with it). Only the persona that locked it unlocks it.
 *
 * Locking, and deleting a paragraph no other text holds, need every user of every assigned author persona to agree (the
 * assigned editors are not asked): done at once when the asker is the only one, otherwise kept as a proposal (see
 * consent.js). Assigned editors have no say there.
 *
 * @typedef {Pick<typeof db, 'select'>} Conn the database or a transaction (what is only read)
 */

const CHUNK = 1000;

/** @param {Conn} conn @param {string} uid @returns {Promise<Set<string>>} the personae a user puppeteers */
export async function personasOf(conn, uid) {
	const rows = await conn.select({ id: userPersona.personaId }).from(userPersona).where(eq(userPersona.userId, uid));
	return new Set(rows.map((r) => r.id));
}

/**
 * @typedef {{ authors: string[], editors: string[], lockedBy: string | null }} Assigned
 * @param {Conn} conn
 * @param {string[]} ids paragraph ids
 * @returns {Promise<Map<string, Assigned>>} every paragraph asked about that exists
 */
export async function assignedTo(conn, ids) {
	/** @type {Map<string, Assigned>} */
	const found = new Map();
	for (let k = 0; k < ids.length; k += CHUNK) {
		const part = ids.slice(k, k + CHUNK);
		for (const r of await conn.select({ id: paragraph.id, lockedBy: paragraph.lockedBy }).from(paragraph).where(inArray(paragraph.id, part))) found.set(r.id, { authors: [], editors: [], lockedBy: r.lockedBy });
		const rows = await conn.select().from(paragraphAssignment).where(inArray(paragraphAssignment.paragraphId, part));
		for (const r of rows) found.get(r.paragraphId)?.[r.role === 'editor' ? 'editors' : 'authors'].push(r.personaId);
	}
	return found;
}

/**
 * Which of these paragraphs are locked against a user.
 * @param {Conn} conn @param {string} uid @param {string[]} ids
 * @returns {Promise<string[]>}
 */
export async function lockedAgainst(conn, uid, ids) {
	if (!ids.length) return [];
	const personas = await personasOf(conn, uid);
	const assigned = await assignedTo(conn, ids);
	return ids.filter((id) => {
		const a = assigned.get(id);
		return !!a && !mayChange(a, personas);
	});
}

/** @param {Conn} conn @param {string[]} personaIds @returns {Promise<string[]>} the users of those personae */
async function usersOf(conn, personaIds) {
	if (!personaIds.length) return [];
	const rows = await conn.select({ id: userPersona.userId }).from(userPersona).where(inArray(userPersona.personaId, personaIds));
	return [...new Set(rows.map((r) => r.id))];
}

/**
 * The users whose agreement locking or deleting a paragraph needs: every user of every assigned author persona.
 * @param {Conn} conn @param {string} paragraphId
 * @returns {Promise<string[]>}
 */
export async function authorUsers(conn, paragraphId) {
	const rows = await conn.select({ id: paragraphAssignment.personaId }).from(paragraphAssignment).where(and(eq(paragraphAssignment.paragraphId, paragraphId), eq(paragraphAssignment.role, 'author')));
	return usersOf(conn, rows.map((r) => r.id));
}

/**
 * Of these paragraphs, the ones that taking out of `textId` would delete (no other text holds them) and that several
 * users author: those need the others' consent first.
 * @param {Conn} conn @param {string} uid who is deleting @param {string} textId @param {string[]} ids
 * @returns {Promise<string[]>}
 */
export async function needConsentToDelete(conn, uid, textId, ids) {
	const out = [];
	for (let k = 0; k < ids.length; k += CHUNK) {
		const part = ids.slice(k, k + CHUNK);
		const lone = await conn.select({ id: textItem.paragraphId }).from(textItem).where(and(inArray(textItem.paragraphId, part), sql`${textItem.textId} <> ${textId}`));
		const shared = new Set(lone.map((r) => r.id));
		for (const id of part) if (!shared.has(id) && (await authorUsers(conn, id)).some((u) => u !== uid)) out.push(id);
	}
	return out;
}

/**
 * Assign the writer to new paragraphs, as author, or as editor when they are only an editor of the text. Paragraphs
 * that are assigned already (content linked from another text) are left as they are.
 * @param {Pick<typeof db, 'select' | 'insert'>} tx @param {string} uid @param {string} textId @param {string[]} ids
 */
export async function assignWriter(tx, uid, textId, ids) {
	if (!ids.length) return;
	const mine = [...(await personasOf(tx, uid))];
	if (!mine.length) return;
	const [author] = await tx.select({ id: textAuthor.personaId }).from(textAuthor).where(and(eq(textAuthor.textId, textId), inArray(textAuthor.personaId, mine))).orderBy(textAuthor.position).limit(1);
	const [editor] = author ? [] : await tx.select({ id: textEditor.personaId }).from(textEditor).where(and(eq(textEditor.textId, textId), inArray(textEditor.personaId, mine))).limit(1);
	const who = author?.id ?? editor?.id;
	if (!who) return;
	for (let k = 0; k < ids.length; k += CHUNK) {
		const part = ids.slice(k, k + CHUNK);
		const unassigned = await tx.select({ id: paragraph.id }).from(paragraph).where(and(inArray(paragraph.id, part), notExists(tx.select().from(paragraphAssignment).where(eq(paragraphAssignment.paragraphId, paragraph.id)))));
		if (unassigned.length) await tx.insert(paragraphAssignment).values(unassigned.map((r) => ({ paragraphId: r.id, personaId: who, role: author ? 'author' : 'editor' }))).onConflictDoNothing();
	}
}

export const PARAGRAPH_LOCKED_MESSAGE = 'This paragraph is locked. Only its assigned authors and editors may change it.';
export const PARAGRAPH_CONSENT_MESSAGE = 'This paragraph has several authors, so it can only be deleted with their consent. Ask for its deletion.';

/** @typedef {{ ok: true, message?: string } | { ok: false, status: number, message: string }} Done */

/**
 * What a user sees of a paragraph's assignment: who it is assigned to, whether it is locked, and what they may do.
 * @param {string} uid @param {string} textId @param {string} paragraphId
 */
export async function paragraphInfo(uid, textId, paragraphId) {
	const s = await standing(uid, textId);
	if (!s?.content || !UUID.test(paragraphId)) return null;
	const [held] = await db.select({ id: textItem.paragraphId }).from(textItem).where(and(eq(textItem.textId, textId), eq(textItem.paragraphId, paragraphId)));
	if (!held) return null;
	const a = (await assignedTo(db, [paragraphId])).get(paragraphId);
	if (!a) return null;
	const mine = await personasOf(db, uid);
	const names = new Map((await namePersonae([...a.authors, ...a.editors, ...(a.lockedBy ? [a.lockedBy] : [])])).map((p) => [p.id, p.name]));
	const list = (/** @type {string[]} */ ids) => ids.map((id) => ({ id, name: names.get(id) ?? 'A persona', mine: mine.has(id) }));
	const writes = s.author || s.editor;
	return {
		authors: list(a.authors),
		editors: list(a.editors),
		locked: !!a.lockedBy,
		lockedBy: a.lockedBy ? { id: a.lockedBy, name: names.get(a.lockedBy) ?? 'A persona', mine: mine.has(a.lockedBy) } : null,
		// the personae of theirs that author it: what they may lock it as
		asAuthor: a.authors.filter((p) => mine.has(p)),
		mayChange: mayChange(a, mine),
		mayAssign: writes && a.authors.some((p) => mine.has(p)),
		// who they may assign: the text's authors and editors, who aren't assigned yet
		...(await assignable(textId, a))
	};
}

/** the personae a paragraph can be assigned: its text's authors as authors, its text's editors as editors @param {string} textId @param {Assigned} a */
async function assignable(textId, a) {
	const taken = new Set([...a.authors, ...a.editors]);
	const authors = (await db.select({ id: textAuthor.personaId }).from(textAuthor).where(eq(textAuthor.textId, textId))).map((r) => r.id).filter((id) => !taken.has(id));
	const editors = (await db.select({ id: textEditor.personaId }).from(textEditor).where(eq(textEditor.textId, textId))).map((r) => r.id).filter((id) => !taken.has(id));
	const names = new Map((await namePersonae([...authors, ...editors])).map((p) => [p.id, p.name]));
	return { assignableAuthors: authors.map((id) => ({ id, name: names.get(id) ?? 'A persona' })), assignableEditors: editors.map((id) => ({ id, name: names.get(id) ?? 'A persona' })) };
}

/**
 * Unlock a paragraph: only the persona that locked it can, through a user of theirs.
 * @param {string} uid @param {string} paragraphId @returns {Promise<Done>}
 */
export async function unlockParagraph(uid, paragraphId) {
	if (!UUID.test(paragraphId)) return { ok: false, status: 404, message: 'No such paragraph.' };
	return db.transaction(async (tx) => {
		const [row] = await tx.select({ lockedBy: paragraph.lockedBy }).from(paragraph).where(eq(paragraph.id, paragraphId)).for('update');
		if (!row) return { ok: false, status: 404, message: 'No such paragraph.' };
		if (!row.lockedBy) return { ok: true };
		if (!(await personasOf(tx, uid)).has(row.lockedBy)) return { ok: false, status: 403, message: 'Only the author who locked this paragraph can unlock it.' };
		await tx.update(paragraph).set({ lockedBy: null, lockedAt: null }).where(eq(paragraph.id, paragraphId));
		return { ok: true };
	});
}

/**
 * Assign a persona to a paragraph, as an author (one of the authors of the text) or an editor (one of its editors). Only
 * a paragraph's assigned authors can assign.
 * @param {string} uid @param {string} textId @param {string} paragraphId @param {string} personaId @param {string} role
 * @returns {Promise<Done>}
 */
export async function assignParagraph(uid, textId, paragraphId, personaId, role) {
	if (!UUID.test(paragraphId) || !UUID.test(personaId) || (role !== 'author' && role !== 'editor')) return { ok: false, status: 400, message: 'Choose a persona and a role.' };
	const info = await paragraphInfo(uid, textId, paragraphId);
	if (!info) return { ok: false, status: 404, message: 'No such paragraph.' };
	if (!info.mayAssign) return { ok: false, status: 403, message: "Only the paragraph's assigned authors can assign it." };
	const open = role === 'author' ? info.assignableAuthors : info.assignableEditors;
	if (!open.some((p) => p.id === personaId)) return { ok: false, status: 409, message: role === 'author' ? 'Only an author of the text, not yet assigned, can be assigned as an author.' : 'Only an editor of the text, not yet assigned, can be assigned as an editor.' };
	await db.insert(paragraphAssignment).values({ paragraphId, personaId, role }).onConflictDoNothing();
	return { ok: true };
}

/**
 * Take one of a user's own personae off a paragraph. The last author can't leave (a paragraph always has an author
 * while it has any); one that locked it unlocks it by leaving.
 * @param {string} uid @param {string} paragraphId @param {string} personaId @returns {Promise<Done>}
 */
export async function leaveParagraph(uid, paragraphId, personaId) {
	if (!UUID.test(paragraphId) || !UUID.test(personaId)) return { ok: false, status: 404, message: 'No such paragraph.' };
	return db.transaction(async (tx) => {
		await tx.select({ id: paragraph.id }).from(paragraph).where(eq(paragraph.id, paragraphId)).for('update');
		if (!(await personasOf(tx, uid)).has(personaId)) return { ok: false, status: 403, message: "That persona isn't yours." };
		const a = (await assignedTo(tx, [paragraphId])).get(paragraphId);
		if (!a || ![...a.authors, ...a.editors].includes(personaId)) return { ok: false, status: 404, message: 'That persona is not assigned to the paragraph.' };
		if (a.authors.length === 1 && a.authors[0] === personaId) return { ok: false, status: 409, message: "A paragraph's last author can't leave it." };
		await tx.delete(paragraphAssignment).where(and(eq(paragraphAssignment.paragraphId, paragraphId), eq(paragraphAssignment.personaId, personaId)));
		if (a.lockedBy === personaId) await tx.update(paragraph).set({ lockedBy: null, lockedAt: null }).where(eq(paragraph.id, paragraphId));
		return { ok: true };
	});
}

/**
 * The locked paragraphs of a text, and whether the user may unlock each (they act as the persona that locked it).
 * @param {string} textId @param {string | null | undefined} uid
 * @returns {Promise<{ id: string, mine: boolean }[]>}
 */
export async function locksOf(textId, uid) {
	const rows = await db
		.select({ id: paragraph.id, lockedBy: paragraph.lockedBy })
		.from(textItem)
		.innerJoin(paragraph, eq(paragraph.id, textItem.paragraphId))
		.where(and(eq(textItem.textId, textId), isNotNull(paragraph.lockedBy)));
	if (!rows.length) return [];
	const mine = uid ? await personasOf(db, uid) : new Set();
	return rows.map((r) => ({ id: r.id, mine: !!r.lockedBy && mine.has(r.lockedBy) }));
}
