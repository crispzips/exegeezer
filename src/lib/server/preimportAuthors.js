import { eq } from 'drizzle-orm';
import { persona } from '#lib/server/db/schema.js';
import { authorityPersonae } from '#lib/server/exegeezer.js';
import { authors } from '#lib/server/importAuthors.js';
import { englishFields } from '#lib/server/english.js';
import { candidateById, findAuthority } from '#lib/server/authorityLinks.js';
import { parseRanges } from '#lib/personaYears.js';
import { OPEN_SOURCES } from '#lib/server/sources/catalog.js';

/**
 * Making the authority personae of every author a corpus could ever import, ahead of any import, and linking each to
 * Wikidata (and so to VIAF and ORCID). The personae are exactly the ones an import would find or make (the same names, years
 * and English forms, through the same functions), so a later import of any of these texts finds them waiting.
 */

/** the corpora with a catalogue to list authors from (source id → the adapter's `catalogAuthors`) */
export const CORPORA = /** @type {const} */ (['perseus', 'openiti', 'suttacentral', 'kanripo', 'gretil', 'sarit']);

/** @typedef {{ author: string, authorYears?: string, authorEnglish?: string, language?: string, matchYears?: string, qid?: string }} Record */

/** @param {string} source @returns {Promise<Record[]>} the distinct authors the corpus's catalogue names, as an import's details would */
export async function corpusAuthors(source) {
	if (!CORPORA.includes(/** @type {any} */ (source))) throw new Error(`No such corpus: ${source}`);
	const mod = await import(`#lib/server/sources/${source}.js`);
	return mod.catalogAuthors();
}

/** @param {string} source the id @returns {string} the name its texts' details carry */
export const nameOf = (source) => OPEN_SOURCES.find((s) => s.id === source)?.name ?? source;

/**
 * What to do with one author of a corpus: make the persona an import would find, and link it unless it is linked.
 * @param {import('#lib/server/exegeezer.js').Conn} conn @param {string} source @param {Record} record
 * @param {{ link?: boolean, skip?: (id: string) => boolean, find?: typeof findAuthority, byId?: typeof candidateById, english?: typeof englishFields }} [options]
 * @returns {Promise<{ id: string, name: string, linked: boolean, skipped?: boolean, how?: string, reason?: string, candidates?: any[] } | null>} null for a record that names no usable author
 */
export async function preimportOne(conn, source, record, { link = true, skip = () => false, find = findAuthority, byId = candidateById, english = englishFields } = {}) {
	/** @type {Record<string, string>} */
	const details = { source: nameOf(source), author: record.author, authorYears: record.authorYears ?? '', language: record.language ?? '' };
	if (record.authorEnglish) details.authorEnglish = record.authorEnglish;
	Object.assign(details, await english(details).catch(() => ({})));
	const [author] = authors([details]);
	if (!author) return null;
	const [id] = await authorityPersonae(conn, [author]);
	if (!id) return null;
	const [row] = await conn.select({ wikidataId: persona.wikidataId }).from(persona).where(eq(persona.id, id));
	if (row?.wikidataId) return { id, name: author.name, linked: true, how: 'already' };
	if (!link) return { id, name: author.name, linked: false, skipped: true };
	// (skip: an author a past run could not match is not asked of Wikidata again)
	if (skip(id)) return { id, name: author.name, linked: false, skipped: true };
	// the years to tell the person by: the persona's, and any the source gives only for matching
	const years = [...author.years, ...parseRanges(record.matchYears ?? '')];
	const choice = record.qid
		? await byId(record.qid).then((candidate) => (candidate ? /** @type {const} */ ({ status: 'linked', candidate, how: 'settled by hand' }) : /** @type {const} */ ({ status: 'unlinked', reason: 'none', candidates: [] })))
		: await find({ name: author.name, english: author.english, years });
	if (choice.status === 'unlinked') return { id, name: author.name, linked: false, reason: choice.reason, candidates: choice.candidates.slice(0, 5) };
	const c = choice.candidate;
	await conn.update(persona).set({ wikidataId: c.qid, viafId: c.viaf, orcId: c.orcid }).where(eq(persona.id, id));
	return { id, name: author.name, linked: true, how: choice.how };
}
