import { sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { SourceError, fetchSource } from './http.js';
import { plain, authorLine, readAuthors, TCP_ID } from './eebo-rows.js';
import { toMarkdown, readHeader } from './eebo-tei.js';
import { languageName } from './hathitrust-rows.js';

/**
 * Early English Books Online, as transcribed by the Text Creation Partnership (EEBO-TCP): about 54,000 books printed between
 * 1473 and 1700, with the Partnership's two later collections, Evans (about 5,000 early American books, to 1800) and ECCO
 * (about 2,500 eighteenth-century books). Their transcriptions are given to the public domain (CC0).
 *
 * The search runs over a catalogue in the database (the `eebo_text` table), loaded from the Partnership's own index by
 * `scripts/eebo-catalogue.mjs`. A book is read from its repository on GitHub (github.com/textcreationpartnership, one per book),
 * only when someone imports it. Nothing is fetched from ProQuest (whose page images these were keyed from, and are not free) or
 * from the University of Michigan's reading site (whose robots.txt turns AI agents away).
 */

const NAME = 'EEBO-TCP';
const RAW = 'https://raw.githubusercontent.com/textcreationpartnership/';
const SITE = 'https://github.com/textcreationpartnership/';
const LICENCE = 'CC0 1.0 (public domain): https://creativecommons.org/publicdomain/zero/1.0/';
const SEARCH_LIMIT = 50;
/** the largest folios run to some thousands of pages */
const MAX_BYTES = 40_000_000;

/** @typedef {{ id: string, eebo: string, stc: string, author: string, date: string, title: string, pages: number }} Row */

/** a `like` pattern for a word, with its own % and _ made plain @param {string} w */
const like = (w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const NOT_LOADED = 'The EEBO-TCP catalogue has not been loaded on this server yet.';

/** @param {unknown} e */
const missingTable = (e) => /** @type {any} */ (e)?.code === '42P01' || /** @type {any} */ (e)?.cause?.code === '42P01';

/** run a query on the catalogue, saying so where it is not there @param {import('drizzle-orm').SQL} query @returns {Promise<any[]>} */
async function catalogue(query) {
	try {
		return /** @type {any} */ (await db.execute(query));
	} catch (e) {
		if (missingTable(e)) throw new SourceError(503, NOT_LOADED);
		throw e;
	}
}

/**
 * @param {string} q words from a title, author or subject (early spellings are matched), or an STC, ProQuest or TCP number
 * @param {{ from?: number, to?: number }} [years] only books printed within these years (a book dated 1685-1688? is within 1686 to 1686)
 * @returns {Promise<import('./index.js').SourceResult[]>}
 */
export async function search(q, { from, to } = {}) {
	const words = plain(q).split(/\s+/).filter(Boolean).slice(0, 8);
	if (!words.length) return [];
	const phrase = words.join(' ');
	const typed = q.trim().toLowerCase();
	/** @type {Row[]} */
	const rows = await catalogue(sql`
		select id, eebo, stc, author, date, title, pages, year_from, year_to
		from eebo_text
		where ${sql.join(
			[
				...words.map((w) => sql`haystack like ${like(w)}`),
				...(Number.isInteger(from) ? [sql`year_to >= ${from}`] : []),
				...(Number.isInteger(to) ? [sql`year_from <= ${to}`] : [])
			],
			sql` and `
		)}
		order by
			case
				when lower(id) = ${typed} or eebo = ${typed} or ('; ' || lower(stc) || ';') like ${`%; ${typed};%`} or (lower(stc) || ';') like ${`% ${typed};%`} then 0
				when haystack like ${`${phrase}%`} or haystack like ${`the ${phrase}%`} or haystack like ${`a ${phrase}%`} then 1
				when haystack like ${like(phrase)} then 2
				else 3
			end, date, length(title), id
		limit ${SEARCH_LIMIT}`);
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		author: authorLine(r.author) || null,
		detail: [r.date, r.pages ? `${r.pages.toLocaleString('en')} ${r.pages === 1 ? 'page' : 'pages'}` : '', r.stc, r.eebo ? `ProQuest ${r.eebo}` : ''].filter(Boolean).join(' · '),
		url: `${SITE}${r.id}`,
		...(r.year_from != null && r.year_to != null ? { years: /** @type {[number, number]} */ ([r.year_from, r.year_to]) } : {})
	}));
}

/** @param {string} id a TCP number such as "A00002" (early English), "N00001" (Evans) or "K000039.000" (ECCO) */
export async function text(id) {
	if (!TCP_ID.test(id)) throw new SourceError(400, `That is not an ${NAME} book.`);
	/** @type {Row[]} */
	const [entry] = await catalogue(sql`select id, eebo, stc, author, date, title, pages from eebo_text where id = ${id}`);
	if (!entry) throw new SourceError(404, `${NAME} has no such book.`);
	const xml = await fetchSource(`${RAW}${id}/master/${id}.xml`, { as: 'text', maxBytes: MAX_BYTES, timeoutMs: 90000, label: `The ${NAME} repository` });
	const header = readHeader(xml);
	// every released book says so; one that does not is not ours to copy
	if (!header.cc0) throw new SourceError(403, 'That file does not give its transcription to the public domain, so it is not imported.');
	const { body, notes, unread } = toMarkdown(xml);
	if (body.length < 40) throw new SourceError(422, 'That text came back empty.');
	const authors = readAuthors(entry.author);
	return {
		title: entry.title,
		notes: [
			`Read from the Text Creation Partnership's repository for this book on GitHub (${id}). The spelling is the printer's; line-end breaks are joined.`,
			...(unread ? ['Some letters or words could not be read from the page images: a • stands for each missing letter, and 〈…〉 for more.'] : []),
			...(notes ? [`Its ${notes.toLocaleString('en')} ${notes === 1 ? 'note is' : 'notes, mostly from the margins, are'} at the end, marked [n] where they stood.`] : [])
		],
		body,
		details: {
			source: NAME,
			sourceUrl: `${SITE}${id}`,
			title: entry.title,
			author: authors.map((a) => a.name).join('; '),
			authorYears: authors.some((a) => a.years) ? authors.map((a) => a.years).join(';') : '',
			published: header.printed || entry.date,
			publisher: 'Text Creation Partnership',
			citation: entry.stc,
			identifier: [`${NAME} ${id}`, entry.eebo ? `ProQuest ${entry.eebo}` : ''].filter(Boolean).join('; '),
			license: LICENCE,
			rights: 'Transcription by the Early English Books Online Text Creation Partnership, which asks, but does not require, to be credited.',
			language: header.languages.map(languageName).join('; ')
		}
	};
}
