import { and, eq, inArray, notExists, sql } from 'drizzle-orm';
import { character, characterText, personaCharacter, userPersona } from '#lib/server/db/schema.js';

/**
 * Characters of imported plays, for multivocal texts: made as the characters of an account's "self" persona (The Exegeezer's, for
 * deposits), which is the persona they belong to. Each play makes its own characters, since a "Duke" or a "Messenger" of one
 * play is not another's.
 * Every function takes the database or a transaction (`conn`).
 */

/** @typedef {Pick<typeof import('#lib/server/db/index.js').db, 'select' | 'insert' | 'delete'>} Conn */

/**
 * What a character's story says of it: its role as the play prints it where that is more than its name, what the cast list
 * says of it, and which play it is in.
 * @param {{ name: string, role: string, description: string }} c @param {string} play the play's title
 */
export function storyOf(c, play) {
	const role = c.role && c.role.toLowerCase() !== c.name.toLowerCase() ? c.role : '';
	const said = [role, c.description].filter(Boolean).join(': ');
	return `${said ? `${said.charAt(0).toUpperCase()}${said.slice(1)}. ` : ''}A character in ${play}.`;
}

/**
 * Make a play's characters under an account's "self" persona (or under the persona given).
 * @param {Conn} conn @param {string} userId the account (The Exegeezer's)
 * @param {string} play the play's title
 * @param {{ id: string, name: string, role: string, description: string }[]} characters from `dracor.cast`
 * @param {string | null} [personaId] the persona they belong to, instead of "self"
 * @returns {Promise<Map<string, string>>} the id the play gives a character -> the character's id here
 */
export async function makeCast(conn, userId, play, characters, personaId = null) {
	const [self] = personaId ? [{ id: personaId }] : await conn.select({ id: userPersona.personaId }).from(userPersona).where(and(eq(userPersona.userId, userId), eq(userPersona.isSelf, true)));
	if (!self) throw new Error('The account has no "self" persona for the characters to belong to.');
	/** @type {Map<string, string>} */
	const made = new Map();
	for (const c of characters) {
		const [row] = await conn.insert(character).values({ name: c.name.slice(0, 200), story: storyOf(c, play) }).returning({ id: character.id });
		await conn.insert(personaCharacter).values({ personaId: self.id, characterId: row.id });
		made.set(c.id, row.id);
	}
	return made;
}

/**
 * The ids of the characters that appear in a text.
 * @param {Pick<Conn, 'select'>} conn @param {string} textId
 */
export async function castOf(conn, textId) {
	return (await conn.select({ id: characterText.characterId }).from(characterText).where(eq(characterText.textId, textId))).map((r) => r.id);
}

/**
 * Remove characters that appear in no text (after a text goes, or an import failed): a character is kept while any text has it.
 * @param {Conn} conn @param {string[]} ids
 */
export async function dropUnused(conn, ids) {
	if (!ids.length) return;
	await conn.delete(character).where(and(inArray(character.id, ids), notExists(sql`(select 1 from ${characterText} where ${characterText.characterId} = ${character.id})`)));
}
