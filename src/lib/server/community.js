import { and, asc, eq, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { follow, persona, personaFollow, user, userPersona } from '#lib/server/db/schema.js';
import { listedActions, publicAbout } from '#lib/server/texts.js';
import { CREDITED, OWNERS } from '#lib/server/ownership.js';
import { exegeezerId } from '#lib/server/exegeezer.js';

/**
 * What a user card shows about another user, and how they relate to the viewer.
 * @typedef {{ id: string, name: string, image: string | null, colors: Record<string, string> | null, bio: string, publicTexts: number, memberSince: string, relations: string[], following: boolean }} Card
 */

/**
 * What a persona card shows. `mine`: the persona is one of the viewer's own. `following`: the viewer follows it,
 * by itself or (`viaUser`) by following a user who has it.
 * @typedef {{ id: string, name: string, image: string | null, colors: Record<string, string> | null, bio: string, publicTexts: number, mine: boolean, relations: string[], following: boolean, viaUser: boolean }} PersonaCard
 */

const LIMIT = 60;

/**
 * The public texts a `where` picks out (publications, palimpsests and others), newest first, to be listed on a page.
 * With a `viewer`, each says what they may do with it (`can`).
 * @param {any} where
 * @param {string | null} viewer
 */
async function publicTexts(where, viewer) {
	const rows = /** @type {{ id: string, title: string, status: string, commentary: boolean }[]} */ ([
		...(await db.execute(sql`
			select t.id, t.title, t.production_status as status, t.type = 'commentary' as commentary from text t
			where t.visibility = 'public' and ${where} order by t.created_at desc limit ${LIMIT}`))
	]);
	return viewer ? Promise.all(rows.map(async (t) => ({ ...t, can: await listedActions(viewer, t.id) }))) : rows;
}
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** ids of the users related to `me` in each way the community page browses by */
export async function relatedIds(/** @type {string} */ me) {
	const rows = async (/** @type {any} */ q) => /** @type {{ id: string }[]} */ (await db.execute(q)).map((r) => r.id);
	// What I am told about another user goes by what is credited to them (never through a pseudonymous persona).
	// amiables: users I follow (or whose anthologies/collections I follow), and users who follow me (or mine, my
	// personae included). Following a persona does not list its user: that would say whose the persona is.
	const iFollow = await rows(sql`select distinct owner_id as id from follow where follower_id = ${me}`);
	const followMe = await rows(sql`
		select follower_id as id from follow where owner_id = ${me}
		union
		select f.follower_id from persona_follow f join user_persona up on up.persona_id = f.persona_id
			where up.user_id = ${me} and f.follower_id <> ${me}`);
	// republic of letters: commentaries on my texts, and mine on theirs
	const commentedOnMine = await rows(sql`
		select distinct co.user_id as id from text c
			join ${OWNERS} mine on mine.text_id = c.commentary_on and mine.user_id = ${me}
			join ${CREDITED} co on co.text_id = c.id and co.user_id <> ${me}`);
	const iCommentedOn = await rows(sql`
		select distinct oo.user_id as id from text c
			join ${OWNERS} mine on mine.text_id = c.id and mine.user_id = ${me}
			join ${CREDITED} oo on oo.text_id = c.commentary_on and oo.user_id <> ${me}`);
	return { iFollow, followMe, commentedOnMine, iCommentedOn };
}

/** ids of the personae related to `me` in each way the community page browses by */
export async function relatedPersonaIds(/** @type {string} */ me) {
	const rows = async (/** @type {any} */ q) => /** @type {{ id: string }[]} */ (await db.execute(q)).map((r) => r.id);
	// followed by themselves
	const iFollow = await rows(sql`select persona_id as id from persona_follow where follower_id = ${me} order by created_at`);
	// republic of letters, most recent commentary first: who wrote commentaries on my texts, and the authors of the
	// texts I wrote commentaries on. My own personae count like any other.
	const commentedOnMine = await rows(sql`
		select a.persona_id as id from text c
			join ${OWNERS} mine on mine.text_id = c.commentary_on and mine.user_id = ${me}
			join text_author a on a.text_id = c.id
		group by a.persona_id order by max(c.created_at) desc`);
	const iCommentedOn = await rows(sql`
		select a.persona_id as id from text c
			join ${OWNERS} mine on mine.text_id = c.id and mine.user_id = ${me}
			join text_author a on a.text_id = c.commentary_on
		group by a.persona_id order by max(c.created_at) desc`);
	return { iFollow, commentedOnMine, iCommentedOn };
}

/**
 * Cards for the given personae, in the given order. A "self" shows as its user's profile name; no other card
 * says whose its persona is (a persona's page does, unless it is pseudonymous). Following a user therefore only
 * shows on their personae that aren't pseudonymous.
 * @param {string[]} ids
 * @param {string} me the viewer
 * @returns {Promise<PersonaCard[]>}
 */
export async function personaCardsFor(ids, me) {
	if (!ids.length) return [];
	const rel = await relatedPersonaIds(me);
	const rows = /** @type {any[]} */ (
		await db.execute(sql`
			select p.id, coalesce(nullif(su.name, ''), p.name) as name, coalesce(p.image, su.image) as image, p.theme_colors as colors, p.description as bio,
				exists (select 1 from user_persona m where m.persona_id = p.id and m.user_id = ${me}) as mine,
				exists (select 1 from user_persona up join follow f on f.kind = 'user' and f.target_id = up.user_id
					where up.persona_id = p.id and f.follower_id = ${me} and (up.is_self or not p.pseudonymous)) as "viaUser",
				(select count(*)::int from text_author a join text t on t.id = a.text_id
					where a.persona_id = p.id and t.visibility = 'public' and t.production_status = 'published') as "publicTexts"
			from persona p
				left join user_persona s on s.persona_id = p.id and s.is_self
				left join "user" su on su.id = s.user_id
			where p.id in ${sql`(${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`}`)
	);
	const byId = new Map(rows.map((r) => [r.id, r]));
	return ids
		.filter((id) => byId.has(id))
		.map((id) => {
			const r = byId.get(id);
			const direct = rel.iFollow.includes(id);
			const viaUser = !r.mine && r.viaUser;
			const relations = [];
			if (direct) relations.push('you follow');
			if (rel.commentedOnMine.includes(id)) relations.push('commented on your texts');
			if (rel.iCommentedOn.includes(id)) relations.push('you commented on theirs');
			return {
				id,
				name: r.name,
				image: r.image ?? null,
				colors: r.colors ?? null,
				bio: r.bio ?? '',
				publicTexts: r.publicTexts,
				mine: r.mine,
				relations,
				following: direct || viaUser,
				viaUser
			};
		});
}

/**
 * Cards for the given users, in the given order.
 * @param {string[]} ids
 * @param {string} me the viewer
 * @returns {Promise<Card[]>}
 */
export async function cardsFor(ids, me) {
	if (!ids.length) return [];
	const rel = await relatedIds(me);
	const rows = /** @type {any[]} */ (
		await db.execute(sql`
			select u.id, u.name, u.image, u.created_at as "createdAt", s.theme_colors as colors, s.description as bio,
				(select count(*)::int from ${CREDITED} o join text t on t.id = o.text_id
						where o.user_id = u.id and t.visibility = 'public' and t.production_status = 'published') as "publicTexts"
			from "user" u
				left join user_persona us on us.user_id = u.id and us.is_self
				left join persona s on s.id = us.persona_id
			where u.id in ${sql`(${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`}`)
	);
	const byId = new Map(rows.map((r) => [r.id, r]));
	return ids
		.filter((id) => byId.has(id) && id !== me)
		.map((id) => {
			const r = byId.get(id);
			const relations = [];
			if (rel.iFollow.includes(id)) relations.push('amiable: you follow');
			if (rel.followMe.includes(id)) relations.push('amiable: follows you');
			if (rel.commentedOnMine.includes(id)) relations.push('commented on your texts');
			if (rel.iCommentedOn.includes(id)) relations.push('you commented on theirs');
			return {
				id,
				name: r.name,
				image: r.image ?? null,
				colors: r.colors ?? null,
				bio: r.bio ?? '',
				publicTexts: r.publicTexts,
				memberSince: new Date(r.createdAt).toISOString(),
				relations,
				following: rel.iFollow.includes(id)
			};
		});
}

/**
 * What a persona's page shows: its card and, unless it is pseudonymous, the cards of the other users who have it.
 * A "self" has no page of its own (`selfOf`: the user whose it is). Null when there is no such persona.
 * @param {string} id
 * @param {string} me the viewer
 */
export async function personaPage(id, me) {
	if (!UUID.test(id)) return null;
	const [card] = await personaCardsFor([id], me);
	if (!card) return null;
	const holders = await db
		.select({ userId: userPersona.userId, isSelf: userPersona.isSelf, pseudonymous: persona.pseudonymous })
		.from(userPersona)
		.innerJoin(persona, eq(persona.id, userPersona.personaId))
		.where(eq(userPersona.personaId, id))
		.orderBy(asc(userPersona.createdAt));
	// an authority persona has no user: it belongs to The Exegeezer (see exegeezer.js)
	if (!holders.length) {
		const [authority] = await db.select({ authority: persona.authority }).from(persona).where(eq(persona.id, id));
		const exegeezer = authority?.authority ? await exegeezerId(db) : null;
		if (exegeezer) holders.push({ userId: exegeezer, isSelf: false, pseudonymous: false });
	}
	const self = holders.find((h) => h.isSelf);
	if (self) return { selfOf: self.userId };
	const pseudonymous = holders.some((h) => h.pseudonymous);
	// nothing about a pseudonymous persona's users leaves the server
	// (the viewer's own persona's page offers nothing to do with its texts)
	const texts = await publicTexts(sql`exists (select 1 from text_author a where a.text_id = t.id and a.persona_id = ${id})`, card.mine ? null : me);
	return { selfOf: null, persona: card, pseudonymous, texts, users: pseudonymous ? [] : await cardsFor(holders.map((h) => h.userId), me) };
}

/**
 * What another user's page shows: their card, their about and their personae that aren't pseudonymous. Null when
 * there is no such user (or it is the viewer, whose page is the profile).
 * @param {string} id
 * @param {string} me the viewer
 */
export async function userPage(id, me) {
	const [card] = await cardsFor([id], me);
	if (!card) return null;
	const [row] = await db.select({ about: user.about, aboutTextId: user.aboutTextId }).from(user).where(eq(user.id, id));
	const own = and(eq(userPersona.userId, id), eq(userPersona.isSelf, false), eq(persona.pseudonymous, false));
	// on The Exegeezer's page, also the authority personae: the real authors it owns
	const authors = (await exegeezerId(db)) === id ? eq(persona.authority, true) : undefined;
	const shown = await db
		.select({ id: persona.id })
		.from(persona)
		.leftJoin(userPersona, eq(persona.id, userPersona.personaId))
		.where(or(own, authors))
		.orderBy(asc(persona.createdAt));
	return {
		user: card,
		about: { markdown: row.about ?? '', text: row.aboutTextId ? await publicAbout(row.aboutTextId, id) : null },
		personae: await personaCardsFor(shown.map((p) => p.id), me),
		// only what is credited to them, so no pseudonymous persona is given away
		texts: await publicTexts(sql`exists (select 1 from ${CREDITED} c where c.text_id = t.id and c.user_id = ${id})`, me)
	};
}

/**
 * users matching a search: name, about, or their "self" description; oldest account first. Their other personae are
 * not searched here (`searchPersonaIds` finds those), so a search for a persona never gives away who has it.
 * `limit`: null for every match.
 * @param {string} q
 * @param {string} me the viewer
 * @param {number | null} [limit]
 */
export async function searchIds(q, me, limit = LIMIT) {
	const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
	const rows = /** @type {{ id: string }[]} */ (
		await db.execute(sql`
			select u.id from "user" u
			where u.id <> ${me} and (
				u.name ilike ${like} or coalesce(u.about, '') ilike ${like}
				or exists (select 1 from user_persona up join persona p on p.id = up.persona_id
					where up.user_id = u.id and up.is_self and coalesce(p.description, '') ilike ${like})
			)
			order by u.created_at limit ${limit}`)
	);
	return rows.map((r) => r.id);
}

/**
 * Other people's personae matching a search by name or description. "self" personae are left out: a search finds
 * those as their users.
 */
export async function searchPersonaIds(/** @type {string} */ q, /** @type {string} */ me) {
	const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
	const rows = /** @type {{ id: string }[]} */ (
		await db.execute(sql`
			select p.id from persona p
			where (p.name ilike ${like} or coalesce(p.description, '') ilike ${like})
				and not exists (select 1 from user_persona up where up.persona_id = p.id and (up.is_self or up.user_id = ${me}))
			order by p.created_at limit ${LIMIT}`)
	);
	return rows.map((r) => r.id);
}

/** every other user, oldest account first (the "everyone" browse row) */
export async function allIds(/** @type {string} */ me) {
	const rows = /** @type {{ id: string }[]} */ (await db.execute(sql`select id from "user" where id <> ${me} order by created_at limit ${LIMIT}`));
	return rows.map((r) => r.id);
}

/** Follow or unfollow a user. Returns false when there is no such user (or it is the follower). */
export async function setFollowingUser(/** @type {string} */ me, /** @type {string} */ target, /** @type {boolean} */ on) {
	if (me === target) return false;
	const [u] = await db.select({ id: user.id }).from(user).where(eq(user.id, target));
	if (!u) return false;
	if (on) await db.insert(follow).values({ followerId: me, kind: 'user', targetId: target, ownerId: target }).onConflictDoNothing();
	else await db.delete(follow).where(and(eq(follow.followerId, me), eq(follow.kind, 'user'), eq(follow.targetId, target)));
	return true;
}

/** Follow or unfollow a persona by itself. Returns false when there is no such persona (or it is the follower's own). */
export async function setFollowingPersona(/** @type {string} */ me, /** @type {string} */ target, /** @type {boolean} */ on) {
	if (!UUID.test(target)) return false;
	const holders = await db.select({ userId: userPersona.userId }).from(userPersona).where(eq(userPersona.personaId, target));
	if (!holders.length || holders.some((h) => h.userId === me)) return false;
	if (on) await db.insert(personaFollow).values({ followerId: me, personaId: target }).onConflictDoNothing();
	else await db.delete(personaFollow).where(and(eq(personaFollow.followerId, me), eq(personaFollow.personaId, target)));
	return true;
}
