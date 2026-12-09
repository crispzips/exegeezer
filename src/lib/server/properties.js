import { and, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { userGroup, user } from '#lib/server/db/schema.js';
import { UUID } from '#lib/server/access.js';
import { propose } from '#lib/server/consent.js';
import { planStatus } from '#lib/server/actions.js';
import { authorChoices, loadTextProperties } from '#lib/server/texts.js';
import { PRIVILEGES } from '#lib/textStatus.js';
import { DISTILLATE_CHOICES } from '#lib/distillate.js';
import { isFog } from '#lib/fog.js';

/**
 * The settings a request changes, checked, as a proposal's payload holds them: only what differs.
 * @typedef {{ title?: string, description?: string, commentPolicy?: string, fog?: string, initialBeads?: string[], productionStatus?: string, visibility?: string,
 *   publishAt?: string, personaIds?: string[], editorIds?: string[], shares?: { userId: string | null, groupId: string | null, privilege: string }[],
 *   distillates?: string }} Change
 *   `distillates`: only with a change that publishes the text: which of its distillates are published with it
 *   (DISTILLATE_CHOICES). Left out, none are. (Sealing needs no choice: a sealed text's are all published at its time.)
 */

const sorted = (/** @type {unknown[]} */ list) => JSON.stringify(list.map((x) => JSON.stringify(x)).sort());
/** @param {{ userId?: string | null, groupId?: string | null, privilege: string }} s */
const share = (s) => ({ userId: s.userId ?? null, groupId: s.groupId ?? null, privilege: s.privilege });

/** @param {unknown} v @returns {string[] | null} */
const ids = (v) => (Array.isArray(v) && v.length <= 200 && v.every((x) => typeof x === 'string' && UUID.test(x)) ? [...new Set(/** @type {string[]} */ (v))] : null);

/**
 * Change a text's settings: any of `Change`'s fields. What needs others' agreement waits for it. An author or editor
 * named who isn't one yet is invited, each on their own; until they have joined, the rest is saved without them.
 * @param {string} id
 * @param {App.Locals} locals
 * @param {Record<string, unknown>} next
 * @returns {Promise<import('#lib/server/consent.js').Outcome>}
 */
export async function changeProperties(id, locals, next) {
	const had = await loadTextProperties(id, locals);
	const uid = locals.user?.id;
	if (!had || !uid) return { ok: false, status: 404, message: 'No such text' };
	const bad = (/** @type {string} */ message) => /** @type {const} */ ({ ok: false, status: 400, message });
	/** @type {Change} */
	const change = {};

	if (typeof next.title === 'string') {
		const title = next.title.trim().slice(0, 200);
		if (!title) return bad('Enter a title.');
		if (title !== had.title) change.title = title;
	}
	if (typeof next.description === 'string') {
		const description = next.description.replace(/\r\n/g, '\n').trim().slice(0, 5000);
		if (description !== had.description) change.description = description;
	}
	if (typeof next.commentPolicy === 'string' && next.commentPolicy !== had.commentPolicy) change.commentPolicy = next.commentPolicy;
	if (next.fog !== undefined) {
		if (!isFog(next.fog)) return bad('Choose no fog, fog or heavy fog.');
		if (!had.tessellated) return bad('Only a beadwork can have fog.');
		if (next.fog !== had.fog) change.fog = next.fog;
	}
	if (next.initialBeads !== undefined) {
		const list = ids(next.initialBeads);
		if (!list) return bad('Choose the initial tiles from the beadwork.');
		if (!had.tessellated) return bad('Only a beadwork has initial tiles.');
		if (!list.every((b) => had.beads.some((h) => h.id === b))) return bad('Choose the initial tiles from the beadwork.');
		if (sorted(list) !== sorted(had.beads.filter((b) => b.initial).map((b) => b.id))) change.initialBeads = list;
	}
	if ((change.fog ?? had.fog) !== 'none' && !(change.initialBeads ?? had.beads.filter((b) => b.initial).map((b) => b.id)).length) return bad('Choose the tiles that are clear at the start, for the fog to close round.');

	// a commentary's status and visibility are not its own to set
	if (had.type !== 'commentary') {
		const wanted = {
			...(typeof next.productionStatus === 'string' && next.productionStatus !== had.productionStatus ? { productionStatus: next.productionStatus } : {}),
			...(typeof next.visibility === 'string' && next.visibility !== had.visibility ? { visibility: next.visibility } : {}),
			...(typeof next.publishAt === 'string' && next.publishAt !== had.publishAt ? { publishAt: next.publishAt } : {})
		};
		if (Object.keys(wanted).length) {
			const planned = planStatus(/** @type {any} */ (had), wanted);
			if ('error' in planned) return bad(planned.error);
			if (planned.productionStatus !== had.productionStatus) change.productionStatus = planned.productionStatus;
			if (planned.visibility !== had.visibility) change.visibility = planned.visibility;
			const publishAt = planned.publishAt?.toISOString();
			if (publishAt && publishAt !== had.publishAt) change.publishAt = publishAt;
			// publishing it: what becomes of its distillates
			if (change.productionStatus === 'published') {
				if (next.distillates !== undefined && !DISTILLATE_CHOICES.includes(/** @type {string} */ (next.distillates))) return bad('Choose what to do with the distillates.');
				if (next.distillates !== undefined) change.distillates = /** @type {string} */ (next.distillates);
			}
		}
	}

	/** the authors and editors asked for, where they differ from what the text has */
	let authors = /** @type {string[] | null} */ (null);
	let editors = /** @type {string[] | null} */ (null);
	/** @type {Set<string>} */
	let own = new Set();
	if (next.personaIds !== undefined) {
		const list = ids(next.personaIds);
		if (!list?.length) return bad('Choose at least one author.');
		if (JSON.stringify(list) !== JSON.stringify(had.personaIds)) {
			own = new Set((await authorChoices(locals)).map((c) => c.id));
			// one of your own stays, so saving never shuts you out of the text
			if (!list.some((p) => own.has(p))) return bad('Choose at least one of your personae as an author.');
			authors = list;
		}
	}
	if (next.editorIds !== undefined) {
		const list = ids(next.editorIds);
		if (!list) return bad('Choose editors from the list.');
		if (sorted(list) !== sorted(had.editorIds)) {
			if (list.some((p) => (authors ?? had.personaIds).includes(p))) return bad('An author needs no editing role as well.');
			editors = list;
		}
	}
	if (next.shares !== undefined) {
		if (!Array.isArray(next.shares) || next.shares.length > 500) return bad('Choose whom to circulate to.');
		const list = next.shares.map((s) => share(s ?? {}));
		const valid = list.every((s) => PRIVILEGES.includes(s.privilege) && !s.userId !== !s.groupId && (!s.userId || typeof s.userId === 'string') && (!s.groupId || UUID.test(s.groupId)));
		const unique = new Set(list.map((s) => s.userId ?? s.groupId)).size === list.length;
		if (!valid || !unique) return bad('Choose whom to circulate to.');
		const before = had.shares.map(share);
		if (sorted(list) !== sorted(before)) {
			const known = new Set(before.map((s) => s.userId ?? s.groupId));
			// new ones: real users, and your own groups
			const users = list.filter((s) => s.userId && !known.has(s.userId)).map((s) => /** @type {string} */ (s.userId));
			const groups = list.filter((s) => s.groupId && !known.has(s.groupId)).map((s) => /** @type {string} */ (s.groupId));
			if (users.length && (await db.select({ id: user.id }).from(user).where(inArray(user.id, users))).length !== users.length) return bad('Choose whom to circulate to.');
			if (groups.length && (await db.select({ id: userGroup.id }).from(userGroup).where(and(inArray(userGroup.id, groups), eq(userGroup.ownerId, uid)))).length !== groups.length) return bad('Choose one of your own groups.');
			change.shares = list;
		}
	}

	const invitations = [
		...(authors ?? []).filter((p) => !had.personaIds.includes(p)).map((personaId) => ({ role: 'author', personaId })),
		...(editors ?? []).filter((p) => !had.editorIds.includes(p)).map((personaId) => ({ role: 'editor', personaId }))
	];
	let invited = false;
	for (const payload of invitations) {
		const asked = await propose(uid, { action: 'invite', textId: id, payload });
		if ('status' in asked) return asked;
		if (!asked.done) invited = true;
	}
	// those who have joined are now among the authors and editors; what is left to do is order them and take others off
	const now = invitations.length ? await loadTextProperties(id, locals) : had;
	if (!now) return { ok: false, status: 404, message: 'No such text' };
	let held = false;
	if (authors) {
		const keep = authors.filter((p) => now.personaIds.includes(p));
		if (!keep.some((p) => own.has(p))) held = true;
		else if (JSON.stringify(keep) !== JSON.stringify(now.personaIds)) change.personaIds = keep;
	}
	if (editors) {
		const keep = editors.filter((p) => now.editorIds.includes(p));
		if (sorted(keep) !== sorted(now.editorIds)) change.editorIds = keep;
	}

	const waiting = invited ? `Invited. Whoever was invited joins once everyone who has a say has agreed.${held ? ' Until then the authors stay as they are.' : ''}` : '';
	if (!Object.keys(change).length) return { ok: true, done: !invited, ...(invited ? { message: waiting } : {}) };
	const outcome = await propose(uid, { action: 'properties', textId: id, payload: change });
	if (!outcome.ok || !invited) return outcome;
	return { ok: true, done: false, message: outcome.done ? `Saved. ${waiting}` : `${waiting} ${outcome.message}` };
}
