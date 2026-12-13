import { and, eq, sql } from 'drizzle-orm';
import { persona, text_, user } from '#lib/server/db/schema.js';
import { formatRanges } from '#lib/personaYears.js';
export { authorNames, authors, fromOpenSources } from '#lib/server/importAuthors.js';

/**
 * The Exegeezer: a superuser account the app's owner controls, the app's official repository of texts. (Whenever the
 * owner says "the exegeezer" he means this user.) It owns the **authority personae**: real authors, named exactly as
 * their texts name them. A text imported from an outside library
 *  - starts, in the importer's copy, with those personae as its authors (they may be removed, and the importer's own
 *    personae added), and
 *  - the first time it is imported by anyone, also gets a copy saved under The Exegeezer (`texts.depositImport`).
 *
 * An authority persona has no `user_persona` row (see the schema), so it never makes The Exegeezer an owner of, or a
 * party to the consent for, a user's copy. Duplicates and ambiguity (two authors, one name; one author, two spellings)
 * are for later: the persona is the one with exactly that name.
 *
 * Every function takes the database or a transaction (`conn`).
 */

export const EXEGEEZER_EMAIL = 'execgeezer+the@gmail.com';
/** @typedef {Pick<typeof import('#lib/server/db/index.js').db, 'select' | 'insert' | 'update' | 'execute'>} Conn */

/** @param {Conn} conn @returns {Promise<string | null>} the id of The Exegeezer's account (null until it is made) */
export async function exegeezerId(conn) {
	const [row] = await conn.select({ id: user.id }).from(user).where(eq(user.email, EXEGEEZER_EMAIL));
	return row?.id ?? null;
}

/**
 * The authority persona for each author (in order): the one with that exact name and those years, made when The Exegeezer has
 * none yet. Names are not unique, so an author who shares a name with another is told apart by years alone, and two with both
 * the same (inevitable, some day) are one persona until someone separates them.
 * A persona found or made also gets the English form of its name where it has none (and the author has one that is not just the name).
 * @param {Conn} conn @param {{ name: string, years: import('#lib/personaYears.js').YearRange[], english?: string, englishFrom?: string }[]} authors @returns {Promise<string[]>}
 */
export async function authorityPersonae(conn, authors) {
	/** @type {string[]} */
	const ids = [];
	for (const { name, years, english, englishFrom } of authors) {
		const want = formatRanges(years);
		const rows = await conn.select({ id: persona.id, yearRanges: persona.yearRanges, nameEnglish: persona.nameEnglish }).from(persona).where(and(eq(persona.authority, true), eq(persona.name, name))).orderBy(persona.createdAt);
		const had = rows.find((r) => formatRanges(/** @type {any} */ (r.yearRanges)) === want);
		let found = had?.id;
		// an English form that is just the name is no other form (nothing to keep beside it)
		const nameEnglish = english && english !== name ? english : null;
		if (!found) {
			const [made] = await conn.insert(persona).values({ name, authority: true, pseudonymous: false, yearRanges: years, nameEnglish, nameEnglishFrom: nameEnglish ? englishFrom || null : null }).returning({ id: persona.id });
			found = made?.id;
		} else if (nameEnglish && !had?.nameEnglish) {
			await conn.update(persona).set({ nameEnglish, nameEnglishFrom: englishFrom || null }).where(eq(persona.id, found));
		}
		if (found && !ids.includes(found)) ids.push(found);
	}
	return ids;
}

/**
 * What identifies an imported text: its source and the id the source gave it (`sourceId`, set when it was fetched), or
 * failing that its own identifier or web address.
 * @param {Record<string, string>} d
 * @returns {Record<string, string> | null}
 */
function keyOf(d) {
	if (!d?.source) return null;
	if (d.sourceId) return { source: d.source, sourceId: d.sourceId };
	if (d.identifier) return { source: d.source, identifier: d.identifier };
	return d.sourceUrl ? { source: d.source, sourceUrl: d.sourceUrl } : null;
}

/**
 * Whether The Exegeezer already holds a copy of an import: a text of its own (not one only being previewed, nor one
 * whose words are gone) made from exactly these source texts, no more. A copy that several were strung together in
 * holds none of them on its own.
 * @param {Conn} conn @param {string} exegeezer @param {Record<string, string>[]} details
 */
export async function holdsImport(conn, exegeezer, details) {
	const keys = details.map(keyOf).filter((k) => k !== null);
	if (!keys.length) return true; // nothing to tell it by: not worth a copy
	return !!(await heldCopy(conn, exegeezer, keys));
}

/**
 * The id of The Exegeezer's text made from exactly these source texts (null if none).
 * @param {Conn} conn @param {string} exegeezer @param {Record<string, string>[]} keys
 * @returns {Promise<string | null>}
 */
async function heldCopy(conn, exegeezer, keys) {
	const rows = await conn.execute(
		sql`select ${text_.id} as id from ${text_}
			where ${text_.userId} = ${exegeezer} and ${text_.productionStatus} not in ('pre-import', 'recanted', 'burned')
				and jsonb_array_length(${text_.importedDetails}) = ${keys.length} and ${text_.importedDetails} @> ${JSON.stringify(keys)}::jsonb
			order by ${text_.createdAt} limit 1`
	);
	return /** @type {{ id: string }[]} */ ([...rows])[0]?.id ?? null;
}

/**
 * The Exegeezer's stored copy of one text from a source, if it has one: its id and the details saved with it.
 * @param {Conn} conn @param {string} sourceName the source's name as its texts' details give it @param {string} sourceId the id the source gave the text
 * @returns {Promise<{ id: string } | null>}
 */
export async function storedCopy(conn, sourceName, sourceId) {
	const exegeezer = await exegeezerId(conn);
	if (!exegeezer) return null;
	const id = await heldCopy(conn, exegeezer, [{ source: sourceName, sourceId }]);
	return id ? { id } : null;
}
