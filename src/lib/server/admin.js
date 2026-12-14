import { publicationYear } from '#lib/publicationYear.js';
import { error } from '@sveltejs/kit';
import { asc, count, desc, eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { comment, persona, text_, textAuthor, user, userPersona } from '#lib/server/db/schema.js';
import { readableBy } from '#lib/server/access.js';
import { CREDITED } from '#lib/server/ownership.js';
import { namedAuthors } from '#lib/server/texts.js';
import { globalCredits, tagsInPublicUse, tagsInUse, tagsOnEach } from '#lib/server/tags.js';
import { allProposals } from '#lib/server/consent.js';
import { allCirculated, allGroups, allRenunciations } from '#lib/server/circulation.js';
import { isPermanent, isPublication } from '#lib/textStatus.js';

/**
 * The admin page: what the profile shows of one user, for all of them. It is there to be looked at: nothing here
 * changes anything, and being an admin gives no further right to open or change a text. The search page lists the same
 * for every signed-in user, without private texts or anyone's groups.
 */

/**
 * Whether the request is an admin's own. An admin switched into another account counts as that account.
 * @param {App.Locals} locals
 */
export const isAdmin = (locals) => /** @type {{ role?: string | null } | undefined} */ (locals.user)?.role === 'admin';

/** Refuses anyone who isn't an admin, as if there were nothing there. @param {App.Locals} locals */
export function requireAdmin(locals) {
	if (!isAdmin(locals)) error(404, 'Not found');
}

/**
 * Everything the admin and search pages list.
 * @param {string} viewerId whoever is looking: what they may already open is marked so
 * @param {{ publicOnly?: boolean }} [options] `publicOnly`: nothing of any private text, whoever's it is, and no groups
 */
export async function everything(viewerId, { publicOnly = false } = {}) {
	// every list of texts, and every count of them, comes from these rows
	const rows = await db
		.select({ id: text_.id, title: text_.title, titleEnglish: text_.titleEnglish, importedDetails: text_.importedDetails, type: text_.type, productionStatus: text_.productionStatus, visibility: text_.visibility, commentaryOn: text_.commentaryOn, createdAt: text_.createdAt, updatedAt: text_.updatedAt })
		.from(text_)
		.where(publicOnly ? eq(text_.visibility, 'public') : undefined)
		.orderBy(desc(text_.updatedAt));
	const byId = new Map(rows.map((t) => [t.id, t]));
	const open = new Set((await db.select({ id: text_.id }).from(text_).where(readableBy(viewerId))).map((t) => t.id));
	const named = await namedAuthors(rows.map((t) => t.id));
	const textTags = await tagsOnEach('text', rows.map((t) => t.id));
	const commented = new Set(rows.flatMap((t) => (t.commentaryOn ? [t.commentaryOn] : [])));
	const comments = new Map((await db.select({ id: comment.commentaryId, n: count() }).from(comment).groupBy(comment.commentaryId)).map((c) => [c.id, c.n]));
	// whose each text may be said to be: never by way of a pseudonymous persona
	const credits = /** @type {{ textId: string, userId: string }[]} */ ([...(await db.execute(sql`select c.text_id as "textId", c.user_id as "userId" from ${CREDITED} c`))]);
	const creditedTo = Map.groupBy(credits, (c) => c.textId);
	const texts = rows.map(({ commentaryOn, importedDetails, ...t }) => {
		const referent = commentaryOn ? byId.get(commentaryOn) : undefined;
		return {
			...t,
			createdAt: t.createdAt.toISOString(),
			updatedAt: t.updatedAt.toISOString(),
			author: named.get(t.id)?.map((a) => a.name).join(', ') || null,
			authors: named.get(t.id)?.map((a) => a.name) ?? [],
			authorsEnglish: named.get(t.id)?.map((a) => a.nameEnglish) ?? [],
			// the year it was published, where its import's details say (null where they do not)
			year: publicationYear(importedDetails),
			userIds: creditedTo.get(t.id)?.map((c) => c.userId) ?? [],
			tags: textTags.get(t.id) ?? [],
			commented: commented.has(t.id),
			open: open.has(t.id),
			...(referent
				? {
						referent: { kind: /** @type {'text' | 'commentary'} */ (referent.type === 'commentary' ? 'commentary' : 'text'), title: referent.title, titleEnglish: referent.titleEnglish },
						comments: comments.get(t.id) ?? 0
					}
				: {})
		};
	});

	const selves = await db
		.select({ userId: userPersona.userId, personaId: userPersona.personaId, userName: user.name })
		.from(userPersona)
		.innerJoin(user, eq(user.id, userPersona.userId))
		.where(eq(userPersona.isSelf, true));
	const selfOf = new Map(selves.map((s) => [s.personaId, s]));
	const personaRows = await db.select().from(persona).orderBy(asc(persona.createdAt));
	const personaTags = await tagsOnEach('persona', personaRows.map((p) => p.id));
	const authored = Map.groupBy(await db.select({ textId: textAuthor.textId, personaId: textAuthor.personaId }).from(textAuthor), (a) => a.personaId);
	// (which user a persona belongs to is not told here, beyond a "self" being named as its user)
	const personae = personaRows.map((p) => {
		const self = selfOf.get(p.id);
		const written = (authored.get(p.id) ?? []).flatMap((a) => texts.find((t) => t.id === a.textId) ?? []);
		return {
			id: p.id,
			name: self?.userName || p.name,
			nameEnglish: self ? null : p.nameEnglish,
			description: p.description,
			image: p.image,
			pseudonymous: p.pseudonymous && !self,
			createdAt: p.createdAt.toISOString(),
			isSelf: !!self,
			// the author of a published, public text, so it can't be deleted
			locked: written.some((t) => isPermanent(t)),
			tags: personaTags.get(p.id) ?? [],
			texts: written.map(({ id, title, titleEnglish, type, productionStatus, visibility, open }) => ({ id, title, titleEnglish, type, productionStatus, visibility, open }))
		};
	});

	const accounts = await db.select().from(user).orderBy(asc(user.createdAt));
	// (a user's picture and colour are their "self" persona's)
	const selfPersona = new Map(selves.map((s) => [s.userId, personaRows.find((p) => p.id === s.personaId)]));
	// each user's texts and commentaries, counted as the Texts and Commentaries tabs list them for that user
	const theirs = Map.groupBy(
		texts.flatMap((t) => t.userIds.map((userId) => ({ userId, commentary: t.type === 'commentary' }))),
		(t) => t.userId
	);
	const users = accounts.map((u) => {
		const self = selfPersona.get(u.id);
		const aboutText = u.aboutTextId ? byId.get(u.aboutTextId) : undefined;
		return {
			id: u.id,
			name: u.name,
			email: u.email,
			emailVerified: u.emailVerified,
			admin: u.role === 'admin',
			image: u.image ?? self?.image ?? null,
			colors: self?.themeColors ?? null,
			about: u.about ?? '',
			aboutText: aboutText && isPublication(aboutText) ? { id: aboutText.id, title: aboutText.title } : null,
			textCount: theirs.get(u.id)?.filter((t) => !t.commentary).length ?? 0,
			commentaryCount: theirs.get(u.id)?.filter((t) => t.commentary).length ?? 0,
			createdAt: u.createdAt.toISOString(),
			updatedAt: u.updatedAt.toISOString()
		};
	});

	const openText = (/** @type {{ textId: string | null }} */ r) => !!r.textId && open.has(r.textId);
	/** what is on a text that isn't among those listed is left out */
	const listed = (/** @type {{ textId: string | null }} */ r) => !r.textId || byId.has(r.textId);
	return {
		users,
		texts,
		personae,
		tagCredits: await globalCredits(),
		usedTags: await (publicOnly ? tagsInPublicUse() : tagsInUse()),
		requests: (await allProposals()).filter(listed).map((r) => ({ ...r, open: openText(r) })),
		renunciations: (await allRenunciations()).filter(listed).map((r) => ({ ...r, open: openText(r) })),
		// (only private texts are circulated)
		circulated: publicOnly ? [] : (await allCirculated()).map((t) => ({ ...t, open: open.has(t.id) })),
		groups: publicOnly ? [] : await allGroups()
	};
}
