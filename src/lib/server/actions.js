import { and, asc, count, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm';
import { bead, paragraph, paragraphAssignment, persona, proposal, renunciation, text_, textAuthor, textEditor, textItem, textShare, userPersona } from '#lib/server/db/schema.js';
import { setAuthors } from '#lib/server/texts.js';
import { selfPersonaId } from '#lib/server/personae.js';
import { isFog } from '#lib/fog.js';
import { lockedParagraphs, syncCommentaries, syncCommentary } from '#lib/server/commentaries.js';
import { authorsShown, burnText, destroyText, dropUnused } from '#lib/server/repression.js';
import { raiseVersion } from '#lib/server/versions.js';
import { wipeBeadwork } from '#lib/server/beadwork.js';
import { publishDistillatesOf } from '#lib/server/distillates.js';
import { HELD_MESSAGE, HELD_TAIL_MESSAGE, isBubbled, isHeld } from '#lib/server/holding.js';
import { COMMENT_POLICIES, LOCKED_MESSAGE, SEALED_TIME_MESSAGE, PUBLIC_MEMORY_MESSAGE, SEALED_MESSAGE, UNSEAL_MESSAGE, VISIBILITIES, choosableStatuses, isPalimpsest, isPermanent, isPublication, isSealed } from '#lib/textStatus.js';

/**
 * Everything that waits on agreement (see consent.js). Each action says whether it still makes sense (`check`: what is
 * wrong, or null) and carries itself out (`run`, in a transaction).
 *
 * @typedef {Parameters<Parameters<typeof import('#lib/server/db/index.js').db.transaction>[0]>[0]} Tx
 * @typedef {Pick<typeof import('#lib/server/db/index.js').db, 'select' | 'execute'>} Conn
 * @typedef {{ textId: string | null, personaId: string | null, action: string, payload: any, proposedBy: string }} Proposal
 * @typedef {{ check: (conn: Conn, p: Proposal) => Promise<string | null>, run: (tx: Tx, p: Proposal) => Promise<void> }} Action
 */

/** @param {Conn} conn @param {string | null} id */
async function textRow(conn, id) {
	if (!id) return null;
	const [row] = await conn.select().from(text_).where(eq(text_.id, id));
	return row ?? null;
}

/** @param {Conn} conn @param {string} textId */
async function authorsOf(conn, textId) {
	const rows = await conn.select({ id: textAuthor.personaId }).from(textAuthor).where(eq(textAuthor.textId, textId)).orderBy(asc(textAuthor.position));
	return rows.map((r) => r.id);
}

/** @param {Conn} conn @param {string} textId */
async function editorsOf(conn, textId) {
	const rows = await conn.select({ id: textEditor.personaId }).from(textEditor).where(eq(textEditor.textId, textId));
	return rows.map((r) => r.id);
}

/** @param {Conn} conn @param {string} textId @param {string} personaId */
async function renunciationOf(conn, textId, personaId) {
	const [row] = await conn.select().from(renunciation).where(and(eq(renunciation.textId, textId), eq(renunciation.personaId, personaId)));
	return row ?? null;
}

/**
 * What a text's status and visibility become, or why they can't. Circulating a private text (naming anyone in
 * `shares`) makes a draft of it a manuscript, for good. Changing visibility alone leaves the status as it is.
 * A sealed text has the time it is to be published (`publishAt`); no other text does. It stays sealed until that time,
 * which never changes.
 * @param {{ productionStatus: string, visibility: string, circulatedAt: Date | string | null, publishAt: Date | string | null }} row
 * @param {{ productionStatus?: string, visibility?: string, publishAt?: unknown, shares?: unknown[] }} next
 * @returns {{ error: string } | { productionStatus: string, visibility: string, publishAt: Date | null, circulating: boolean }}
 */
export function planStatus(row, next) {
	const visibility = next.visibility ?? row.visibility;
	let productionStatus = next.productionStatus ?? row.productionStatus;
	const circulating = visibility === 'private' && !!next.shares?.length;
	const circulated = !!row.circulatedAt || circulating;
	if (!VISIBILITIES.includes(visibility)) return { error: 'Choose a visibility.' };
	if (productionStatus !== row.productionStatus && !choosableStatuses(true).concat('draft').includes(productionStatus)) return { error: 'Choose a production status.' };
	if (productionStatus === 'draft' && circulated) productionStatus = 'manuscript';
	if (productionStatus === 'manuscript' && !circulated) return { error: 'A draft becomes a manuscript by being circulated.' };
	if (productionStatus === 'published' && visibility !== 'public') return { error: "A private text can't be published. Circulate it instead." };
	const sealed = row.productionStatus === 'sealed';
	if (sealed && productionStatus === 'published') return { error: SEALED_TIME_MESSAGE };
	if (sealed && productionStatus !== 'sealed') return { error: UNSEAL_MESSAGE };
	if (productionStatus !== 'sealed') {
		if (next.publishAt) return { error: 'Only a sealed text is set to be published later.' };
		return { productionStatus, visibility, publishAt: null, circulating };
	}
	const given = next.publishAt ?? row.publishAt;
	const publishAt = typeof given === 'string' || given instanceof Date ? new Date(given) : null;
	// (a year past 9999 is more than the database is sent)
	if (!publishAt || !(publishAt.getTime() < Date.UTC(10000, 0))) return { error: 'A sealed text needs the time it is to be published.' };
	if (sealed && row.publishAt && publishAt.getTime() !== new Date(row.publishAt).getTime()) return { error: SEALED_TIME_MESSAGE };
	return { productionStatus, visibility, publishAt, circulating };
}

/** Change a text's settings. Authors and editors can be taken off here, but join only by invitation. @type {Action} */
const properties = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row) return 'No such text';
		const next = p.payload ?? {};
		if (isPermanent(row) && Object.keys(next).some((k) => k !== 'commentPolicy')) return LOCKED_MESSAGE;
		if (next.commentPolicy !== undefined && !COMMENT_POLICIES.includes(next.commentPolicy)) return 'Choose who may comment.';
		if (next.fog !== undefined && (!isFog(next.fog) || !row.tessellation)) return 'Only a beadwork can have fog, and none, fog or heavy fog.';
		if (next.initialBeads !== undefined) {
			const wanted = Array.isArray(next.initialBeads) ? next.initialBeads : null;
			if (!wanted || !row.tessellation) return 'Choose the initial tiles from the beadwork.';
			const found = wanted.length ? await conn.select({ id: bead.id }).from(bead).where(and(eq(bead.textId, row.id), inArray(bead.id, wanted))) : [];
			if (found.length !== wanted.length) return 'Choose the initial tiles from the beadwork.';
		}
		if (next.title !== undefined && !next.title) return 'Enter a title.';
		// a sealed text's title and description stay as its words do
		if (isSealed(row) && (next.title !== undefined || next.description !== undefined)) return SEALED_MESSAGE;
		if (row.type === 'commentary') {
			if (next.productionStatus !== undefined || next.visibility !== undefined || next.publishAt !== undefined) return "A commentary's status and visibility follow the text it is on. Mark its comments public or private instead.";
		} else {
			const planned = planStatus(row, next);
			if ('error' in planned) return planned.error;
			// sealing a text, or changing its time: that time is still to come (checked again once everyone has agreed)
			const sealing = next.publishAt !== undefined || (next.productionStatus === 'sealed' && row.productionStatus !== 'sealed');
			if (sealing && planned.publishAt && planned.publishAt <= new Date()) return 'Choose a time still to come.';
		}
		const had = await authorsOf(conn, row.id);
		if (next.personaIds) {
			if (!next.personaIds.length) return 'Choose at least one author.';
			if (next.personaIds.some((/** @type {string} */ id) => !had.includes(id))) return 'Authors join by invitation.';
		}
		const authors = next.personaIds ?? had;
		if (next.editorIds) {
			const editors = await editorsOf(conn, row.id);
			if (next.editorIds.some((/** @type {string} */ id) => !editors.includes(id))) return 'Editors join by invitation.';
			if (next.editorIds.some((/** @type {string} */ id) => authors.includes(id))) return 'An author needs no editing role as well.';
		}
		return null;
	},
	async run(tx, p) {
		const row = /** @type {typeof text_.$inferSelect} */ (await textRow(tx, p.textId));
		const { title, description, commentPolicy, fog, initialBeads, personaIds, editorIds, shares, distillates } = p.payload ?? {};
		const commentary = row.type === 'commentary';
		const planned = commentary ? null : /** @type {Exclude<ReturnType<typeof planStatus>, { error: string }>} */ (planStatus(row, p.payload ?? {}));
		// (a commentary is private until something in it is public, and its status then follows from having been circulated)
		const circulating = planned ? planned.circulating : row.visibility === 'private' && !!shares?.length;
		// its distillates are published with it only as chosen (a sealed text's are all published at its time: sealed.js)
		const publishing = planned?.productionStatus === 'published' && row.productionStatus !== 'published';
		await tx
			.update(text_)
			.set({
				...(title !== undefined ? { title } : {}),
				...(description !== undefined ? { description: description || null } : {}),
				...(commentPolicy !== undefined ? { commentPolicy } : {}),
				...(fog !== undefined ? { fog } : {}),
				...(planned ? { productionStatus: planned.productionStatus, visibility: planned.visibility, publishAt: planned.publishAt } : {}),
				...(publishing ? { publishedAt: new Date() } : {}),
				...(circulating && !row.circulatedAt ? { circulatedAt: new Date() } : {})
			})
			.where(eq(text_.id, row.id));
		if (initialBeads) {
			await tx.update(bead).set({ initial: false }).where(eq(bead.textId, row.id));
			if (initialBeads.length) await tx.update(bead).set({ initial: true }).where(and(eq(bead.textId, row.id), inArray(bead.id, initialBeads)));
		}
		if (publishing && distillates === 'all') await publishDistillatesOf(tx, row.id);
		if (personaIds) await setAuthors(tx, row.id, personaIds);
		if (editorIds) {
			await tx.delete(textEditor).where(eq(textEditor.textId, row.id));
			if (editorIds.length) await tx.insert(textEditor).values(editorIds.map((/** @type {string} */ personaId) => ({ textId: row.id, personaId })));
		}
		// an author is not also listed as an editor
		if (personaIds?.length) await tx.delete(textEditor).where(and(eq(textEditor.textId, row.id), inArray(textEditor.personaId, personaIds)));
		if (shares) {
			await tx.delete(textShare).where(eq(textShare.textId, row.id));
			if (shares.length) await tx.insert(textShare).values(shares.map((/** @type {any} */ s) => ({ textId: row.id, userId: s.userId ?? null, groupId: s.groupId ?? null, privilege: s.privilege })));
		}
		if (commentary) await syncCommentary(tx, row.id);
		else await syncCommentaries(tx, row.id);
	}
};

export const ROLES = ['author', 'editor'];

/**
 * A persona joins a text as an author or an editor: `{ role, personaId }`. The text's authors invite, and whoever has
 * the persona agrees (see consent.js).
 * @type {Action}
 */
const invite = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row) return 'No such text';
		if (isPermanent(row)) return LOCKED_MESSAGE;
		const { role, personaId } = p.payload ?? {};
		if (!ROLES.includes(role) || !personaId) return 'Choose whom to invite.';
		const [had] = await conn.select({ id: userPersona.personaId }).from(userPersona).where(eq(userPersona.personaId, personaId)).limit(1);
		if (!had) return 'Nobody has that persona, so nobody can accept.';
		if ((await authorsOf(conn, row.id)).includes(personaId)) return 'That persona is already an author of this text.';
		if (role === 'editor') return (await editorsOf(conn, row.id)).includes(personaId) ? 'That persona is already an editor of this text.' : null;
		return (await renunciationOf(conn, row.id, personaId)) ? 'A persona that has renounced this text returns only by undoing its renunciation.' : null;
	},
	async run(tx, p) {
		const textId = /** @type {string} */ (p.textId);
		const { role, personaId } = p.payload;
		if (role === 'author') {
			await setAuthors(tx, textId, [...(await authorsOf(tx, textId)), personaId]);
			await tx.delete(textEditor).where(and(eq(textEditor.textId, textId), eq(textEditor.personaId, personaId)));
		} else await tx.insert(textEditor).values({ textId, personaId });
		// a change of authors or editors still waiting was drawn up before they joined: it must not take them off again
		const key = role === 'author' ? 'personaIds' : 'editorIds';
		const waiting = await tx.select().from(proposal).where(and(eq(proposal.textId, textId), eq(proposal.action, 'properties')));
		for (const w of waiting) {
			const payload = /** @type {Record<string, any>} */ (w.payload);
			if (payload[key]) await tx.update(proposal).set({ payload: { ...payload, [key]: [...payload[key], personaId] } }).where(eq(proposal.id, w.id));
		}
	}
};

/**
 * A text can be repressed once it is permanent (a publication or palimpsest), or while it is held (see holding.js), as
 * it can't be deleted then.
 * @param {Conn} conn @param {typeof text_.$inferSelect} row
 */
const repressible = async (conn, row) => isPermanent(row) || (await isHeld(row.id, conn));

/** Bring a repressed (or restored) text's commentaries up to date, and itself if it is one. @param {Tx} tx @param {typeof text_.$inferSelect} row */
async function follow(tx, row) {
	await syncCommentaries(tx, row.id);
	if (row.commentaryOn) await syncCommentary(tx, row.id);
}

/** Recanting: a text's words are hidden from all but its authors and editors. @type {Action} */
const recant = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row) return 'No such text';
		if (isPalimpsest(row)) return 'This text has been recanted or burned already.';
		// (a sealed text is published at its time, and nothing unseals it)
		if (isSealed(row)) return "A sealed text can't be recanted. It can be burned, or recanted once published.";
		return (await repressible(conn, row)) ? null : 'Only a publication, or a text held as a bead, can be recanted.';
	},
	async run(tx, p) {
		const row = /** @type {typeof text_.$inferSelect} */ (await textRow(tx, p.textId));
		await tx.update(text_).set({ productionStatus: 'recanted', repressedFrom: row.productionStatus, repressedAuthors: await authorsShown(row.id) }).where(eq(text_.id, row.id));
		await follow(tx, row);
	}
};

/** Derecanting: a recanted text is as it was before. @type {Action} */
const derecant = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row) return 'No such text';
		return row.productionStatus === 'recanted' ? null : 'Only a recanted text can be derecanted.';
	},
	async run(tx, p) {
		const row = /** @type {typeof text_.$inferSelect} */ (await textRow(tx, p.textId));
		await tx.update(text_).set({ productionStatus: row.repressedFrom ?? 'published', repressedFrom: null, repressedAuthors: null }).where(eq(text_.id, row.id));
		await follow(tx, row);
	}
};

/** Burning: a text, recanted or not, loses its words for good. Only this one text's: nothing else is destroyed. @type {Action} */
const burn = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row) return 'No such text';
		if (row.productionStatus === 'burned') return 'This text has been burned already.';
		return (await repressible(conn, row)) ? null : 'Only a publication, or a text held as a bead, can be burned.';
	},
	async run(tx, p) {
		await burnText(tx, /** @type {string} */ (p.textId));
	}
};

/** Deleting a text that was never published: all of it goes, and the commentaries on it. Not while it is held. @type {Action} */
const remove = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row) return 'No such text';
		if (isPermanent(row)) return LOCKED_MESSAGE;
		if (await isBubbled(row.id, conn)) return HELD_MESSAGE;
		return (await isHeld(row.id, conn)) ? HELD_TAIL_MESSAGE : null;
	},
	async run(tx, p) {
		await destroyText(tx, /** @type {string} */ (p.textId));
	}
};

/** Wiping a text clean: its content goes, the text and its settings stay. @type {Action} */
const wipe = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row) return 'No such text';
		if (isPublication(row) && row.type !== 'commentary') return LOCKED_MESSAGE;
		if (isPalimpsest(row)) return LOCKED_MESSAGE;
		if (isSealed(row)) return SEALED_MESSAGE;
		return row.type === 'commentary' && (await lockedParagraphs(conn, row.id)).size ? PUBLIC_MEMORY_MESSAGE : null;
	},
	async run(tx, p) {
		const id = /** @type {string} */ (p.textId);
		await raiseVersion(tx, id);
		const items = await tx.select({ p: textItem.paragraphId, s: textItem.sectionId }).from(textItem).where(eq(textItem.textId, id));
		await wipeBeadwork(tx, id);
		await tx.delete(textItem).where(eq(textItem.textId, id));
		await dropUnused(tx, /** @type {string[]} */ (items.map((i) => i.p).filter(Boolean)), /** @type {string[]} */ (items.map((i) => i.s).filter(Boolean)));
		await tx.update(text_).set({ updatedAt: new Date() }).where(eq(text_.id, id));
		await syncCommentary(tx, id);
	}
};

/** An author persona leaves a co-authored text, on its own account. The renunciation stays on record. @type {Action} */
const renounce = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row || !p.personaId) return 'No such text';
		const extreme = !!p.payload?.extreme;
		const had = await renunciationOf(conn, row.id, p.personaId);
		if (had) return extreme && !had.extreme ? null : 'That persona has renounced this text already.';
		const authors = await authorsOf(conn, row.id);
		if (!authors.includes(p.personaId)) return 'That persona is not an author of this text.';
		return authors.length > 1 ? null : 'Only a co-authored text can be renounced.';
	},
	async run(tx, p) {
		const textId = /** @type {string} */ (p.textId);
		const personaId = /** @type {string} */ (p.personaId);
		const extreme = !!p.payload?.extreme;
		// an ordinary renunciation made one with extreme prejudice
		if (await renunciationOf(tx, textId, personaId)) {
			await tx.update(renunciation).set({ extreme }).where(and(eq(renunciation.textId, textId), eq(renunciation.personaId, personaId)));
			return;
		}
		const authors = await authorsOf(tx, textId);
		await tx.insert(renunciation).values({ textId, personaId, extreme, position: authors.indexOf(personaId) });
		await setAuthors(tx, textId, authors.filter((a) => a !== personaId));
	}
};

/** An author undoes an ordinary renunciation, and takes their place again. @type {Action} */
const unrenounce = {
	async check(conn, p) {
		if (!p.textId || !p.personaId) return 'No such text';
		const had = await renunciationOf(conn, p.textId, p.personaId);
		if (!had) return 'There is no renunciation to undo.';
		return had.extreme ? "A renunciation with extreme prejudice can't be undone." : null;
	},
	async run(tx, p) {
		const textId = /** @type {string} */ (p.textId);
		const personaId = /** @type {string} */ (p.personaId);
		const had = /** @type {typeof renunciation.$inferSelect} */ (await renunciationOf(tx, textId, personaId));
		const authors = (await authorsOf(tx, textId)).filter((a) => a !== personaId);
		authors.splice(Math.min(had.position, authors.length), 0, personaId);
		await tx.delete(renunciation).where(and(eq(renunciation.textId, textId), eq(renunciation.personaId, personaId)));
		await tx.delete(textEditor).where(and(eq(textEditor.textId, textId), eq(textEditor.personaId, personaId)));
		await setAuthors(tx, textId, authors);
	}
};

/**
 * Mark comments in a commentary public or private: `{ public, paragraphIds? }` (no ids: the whole commentary). What has
 * entered public memory stays public.
 * @type {Action}
 */
const mark = {
	async check(conn, p) {
		const row = await textRow(conn, p.textId);
		if (!row || row.type !== 'commentary') return 'No such commentary';
		if (isPalimpsest(row)) return LOCKED_MESSAGE;
		const ids = p.payload?.paragraphIds;
		if (!ids) return null;
		const locked = await lockedParagraphs(conn, row.id);
		return !p.payload.public && ids.some((/** @type {string} */ id) => locked.has(id)) ? PUBLIC_MEMORY_MESSAGE : null;
	},
	async run(tx, p) {
		const id = /** @type {string} */ (p.textId);
		const locked = await lockedParagraphs(tx, id);
		const held = await tx.select({ id: textItem.paragraphId }).from(textItem).where(eq(textItem.textId, id));
		const wanted = p.payload.paragraphIds ? new Set(p.payload.paragraphIds) : null;
		const ids = /** @type {string[]} */ (held.map((h) => h.id).filter((x) => x && (!wanted || wanted.has(x)) && !locked.has(x)));
		for (let k = 0; k < ids.length; k += 5000) await tx.update(paragraph).set({ public: !!p.payload.public }).where(inArray(paragraph.id, ids.slice(k, k + 5000)));
		await tx.update(text_).set({ updatedAt: new Date() }).where(eq(text_.id, id));
		await syncCommentary(tx, id);
	}
};

/** Change a persona's name, description, picture or pseudonymity. @type {Action} */
const persona_update = {
	async check(conn, p) {
		const [row] = await conn.select({ id: persona.id }).from(persona).where(eq(persona.id, /** @type {string} */ (p.personaId)));
		return row ? null : 'Persona not found.';
	},
	async run(tx, p) {
		await tx.update(persona).set(p.payload).where(eq(persona.id, /** @type {string} */ (p.personaId)));
	}
};

/**
 * Delete a persona for the user who asked: it stops being theirs, and goes altogether when it is nobody's. A persona
 * that authors a published text, or has renounced a text, stays.
 * @type {Action}
 */
const persona_delete = {
	async check(conn, p) {
		const id = /** @type {string} */ (p.personaId);
		const [link] = await conn.select({ isSelf: userPersona.isSelf }).from(userPersona).where(and(eq(userPersona.userId, p.proposedBy), eq(userPersona.personaId, id)));
		if (!link) return 'Persona not found.';
		if (link.isSelf) return 'Your "self" persona can\'t be deleted.';
		const rows = await conn.select({ productionStatus: text_.productionStatus, visibility: text_.visibility }).from(textAuthor).innerJoin(text_, eq(textAuthor.textId, text_.id)).where(eq(textAuthor.personaId, id));
		if (rows.some(isPermanent)) return "This persona is the author of a published or repressed text, so it can't be deleted.";
		const [gone] = await conn.select({ id: renunciation.textId }).from(renunciation).where(eq(renunciation.personaId, id)).limit(1);
		return gone ? "This persona has renounced a text, which stays on record, so it can't be deleted." : null;
	},
	async run(tx, p) {
		const id = /** @type {string} */ (p.personaId);
		const uid = p.proposedBy;
		const self = await selfPersonaId(uid);
		const others = await tx.select({ userId: userPersona.userId }).from(userPersona).where(and(eq(userPersona.personaId, id), ne(userPersona.userId, uid)));
		const shared = others.length > 0;
		const mine = await tx.select({ id: userPersona.personaId }).from(userPersona).where(eq(userPersona.userId, uid));
		const kept = new Set(mine.map((m) => m.id).filter((x) => x !== id));
		// The persona stops being an author; where that would leave the user no author persona, "self" takes its place.
		// A shared persona lives on for its other users, so it only leaves the texts saved under this account.
		const affected = await tx
			.select({ id: text_.id })
			.from(textAuthor)
			.innerJoin(text_, eq(textAuthor.textId, text_.id))
			.where(and(eq(textAuthor.personaId, id), shared ? eq(text_.userId, uid) : undefined));
		for (const { id: textId } of affected) {
			const rest = (await authorsOf(tx, textId)).filter((x) => x !== id);
			await setAuthors(tx, textId, rest.some((x) => kept.has(x)) || !self ? rest : [...rest, self]);
		}
		await tx.delete(userPersona).where(and(eq(userPersona.userId, uid), eq(userPersona.personaId, id)));
		const [{ n }] = await tx.select({ n: count() }).from(userPersona).where(eq(userPersona.personaId, id));
		if (n === 0) await tx.delete(persona).where(eq(persona.id, id));
	}
};

/**
 * Lock a paragraph, for its authors, against any change but theirs and those of its assigned editors. `payload`:
 * `{ paragraphId, personaId }`, the author persona that locks it (and so the only one that may unlock it).
 * @type {Action}
 */
const paragraph_lock = {
	async check(conn, p) {
		const { paragraphId, personaId } = p.payload ?? {};
		const [row] = await conn.select({ lockedBy: paragraph.lockedBy }).from(paragraph).where(eq(paragraph.id, paragraphId));
		if (!row) return 'No such paragraph.';
		if (row.lockedBy) return 'This paragraph is locked already.';
		const [a] = await conn.select().from(paragraphAssignment).where(and(eq(paragraphAssignment.paragraphId, paragraphId), eq(paragraphAssignment.personaId, personaId), eq(paragraphAssignment.role, 'author')));
		return a ? null : 'Only an author the paragraph is assigned to can lock it.';
	},
	async run(tx, p) {
		await tx.update(paragraph).set({ lockedBy: p.payload.personaId, lockedAt: new Date() }).where(eq(paragraph.id, p.payload.paragraphId));
	}
};

/**
 * Delete a paragraph several authors are assigned to: it is taken out of the text it was asked in, and goes altogether
 * when no other text holds it. `payload`: `{ paragraphId }`.
 * @type {Action}
 */
const paragraph_delete = {
	async check(conn, p) {
		const [item] = await conn.select({ position: textItem.position }).from(textItem).where(and(eq(textItem.textId, /** @type {string} */ (p.textId)), eq(textItem.paragraphId, p.payload?.paragraphId)));
		return item ? null : 'That paragraph is not in the text any more.';
	},
	async run(tx, p) {
		const textId = /** @type {string} */ (p.textId);
		const paragraphId = p.payload.paragraphId;
		const here = eq(textItem.textId, textId);
		await tx.delete(bead).where(and(eq(bead.textId, textId), eq(bead.paragraphId, paragraphId)));
		const [gone] = await tx.delete(textItem).where(and(here, eq(textItem.paragraphId, paragraphId))).returning({ position: textItem.position });
		if (gone) {
			// close the gap, so positions stay 0, 1, 2… (by way of negative numbers: no two rows may share one, even midway)
			await tx.update(textItem).set({ position: sql`-${textItem.position}` }).where(and(here, gt(textItem.position, gone.position)));
			await tx.update(textItem).set({ position: sql`-${textItem.position} - 1` }).where(and(here, lt(textItem.position, 0)));
		}
		await tx.delete(paragraph).where(and(eq(paragraph.id, paragraphId), sql`not exists (select 1 from text_item i where i.paragraph_id = ${paragraphId})`));
		await raiseVersion(tx, textId);
		await tx.update(text_).set({ updatedAt: new Date() }).where(eq(text_.id, textId));
	}
};

/** @type {Record<string, Action>} */
export const ACTIONS = {
	properties,
	invite,
	recant,
	derecant,
	burn,
	delete: remove,
	wipe,
	renounce,
	unrenounce,
	mark,
	persona_update,
	persona_delete,
	paragraph_lock,
	paragraph_delete
};

/** the actions a persona's own users decide (the rest are decided by every user of every author of the text) */
/** what is asked of a paragraph's authors, whatever the text it is asked in */
export const PARAGRAPH_SCALE = new Set(['paragraph_lock', 'paragraph_delete']);

export const PERSONA_SCALE = new Set(['renounce', 'unrenounce', 'persona_update', 'persona_delete']);
