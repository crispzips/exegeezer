import { redirect } from '@sveltejs/kit';
import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { character, characterText, personaCharacter, text_ } from '#lib/server/db/schema.js';
import { everything } from '#lib/server/admin.js';
import { tagsOnEach } from '#lib/server/tags.js';

/**
 * The characters that appear in at least one public text, each with the personae it belongs to and the public texts it
 * appears in (never a private one: a character found only in private texts is not listed).
 * @param {{ id: string, name: string }[]} personae named as the search page names them
 */
async function publicCharacters(personae) {
	const appearances = await db
		.select({ characterId: characterText.characterId, id: text_.id, title: text_.title })
		.from(characterText)
		.innerJoin(text_, eq(text_.id, characterText.textId))
		.where(eq(text_.visibility, 'public'))
		.orderBy(asc(text_.title));
	const ids = [...new Set(appearances.map((a) => a.characterId))];
	if (!ids.length) return [];
	const rows = await db.select().from(character).where(inArray(character.id, ids));
	const belongs = await db.select({ characterId: personaCharacter.characterId, personaId: personaCharacter.personaId }).from(personaCharacter).where(inArray(personaCharacter.characterId, ids));
	const tags = await tagsOnEach('character', ids);
	const nameOf = new Map(personae.map((p) => [p.id, p.name]));
	return rows
		.map((c) => ({
			id: c.id,
			name: c.name,
			story: c.story,
			createdAt: c.createdAt.toISOString(),
			tags: tags.get(c.id) ?? [],
			personae: belongs.filter((b) => b.characterId === c.id).map((b) => ({ id: b.personaId, name: nameOf.get(b.personaId) ?? '' })),
			texts: appearances.filter((a) => a.characterId === c.id).map(({ id, title }) => ({ id, title }))
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

// for now every signed-in user is given the lists an admin has, without private texts or circulation (groups included),
// and without anyone's email address, role or whether their email is confirmed
export const load = async ({ locals }) => {
	if (!locals.user) redirect(302, '/login');
	const { users, circulated, groups, ...lists } = await everything(locals.user.id, { publicOnly: true });
	return { ...lists, users: users.map(({ email, emailVerified, admin, ...u }) => u), characters: await publicCharacters(lists.personae) };
};
