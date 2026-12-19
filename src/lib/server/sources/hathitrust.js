import { sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { SourceError } from './http.js';
import { plain, languageName } from './hathitrust-rows.js';

/**
 * HathiTrust Digital Library: its public-domain volumes (rights code `pd`, public domain everywhere), about seven million.
 *
 * The search runs over a catalogue in the database (the `hathi_volume` table), loaded from HathiTrust's own Hathifiles by
 * `scripts/hathitrust-catalogue.mjs`. Nothing is fetched from hathitrust.org when someone searches. The text of a volume cannot be
 * imported yet: HathiTrust retired its Data API in July 2024, and each result links to its page on HathiTrust, to read there.
 */

const SITE = 'https://babel.hathitrust.org/cgi/pt?id=';
const SEARCH_LIMIT = 50;

/** @typedef {{ htid: string, title: string, author: string, year: number | null, lang: string, volume: string }} Row */

/** a `like` pattern for a word, with its own % and _ made plain @param {string} w */
const like = (w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Lets a person know that the catalogue has not been loaded, instead of showing an empty list. */
const NOT_LOADED = 'The HathiTrust catalogue has not been loaded on this server yet.';

/** @param {unknown} e */
const missingTable = (e) => /** @type {any} */ (e)?.code === '42P01' || /hathi_volume/.test(String(/** @type {any} */ (e)?.message ?? ''));

/** @type {{ at: number, rows: { language: string, texts: number }[] } | null} */
let languageCache = null;

/** The languages the volumes are in, most volumes first, for a filter. @returns {Promise<{ language: string, texts: number }[]>} */
export async function languages() {
	if (languageCache && Date.now() - languageCache.at < 3_600_000) return languageCache.rows;
	/** @type {{ lang: string, n: number }[]} */
	let found;
	try {
		found = /** @type {any} */ (await db.execute(sql`select lang, count(*)::int as n from hathi_volume where lang <> '' group by lang`));
	} catch (e) {
		if (missingTable(e)) return [];
		throw e;
	}
	/** @type {Map<string, number>} */
	const byName = new Map();
	for (const { lang, n } of found) byName.set(languageName(lang), (byName.get(languageName(lang)) ?? 0) + n);
	const rows = [...byName].map(([language, texts]) => ({ language, texts })).sort((a, b) => b.texts - a.texts);
	languageCache = { at: Date.now(), rows };
	return rows;
}

/**
 * @param {string} q words from a title or author, or a HathiTrust id like "uc1.b3090"
 * @param {{ language?: string, from?: number, to?: number }} [options] language: only volumes in this language (a name as `languages` gives it); from, to: only volumes of these years
 * @returns {Promise<import('./index.js').SourceResult[]>}
 */
export async function search(q, { language, from, to } = {}) {
	const words = plain(q).split(/\s+/).filter(Boolean).slice(0, 8);
	if (!words.length) return [];
	const phrase = words.join(' ');
	const where = words.map((w) => sql`haystack like ${like(w)}`);
	let codes = /** @type {string[] | null} */ (null);
	if (language) {
		codes = (await db.execute(sql`select distinct lang from hathi_volume where lang <> ''`)).map((r) => String(r.lang)).filter((c) => languageName(c) === language);
		if (!codes.length) return [];
	}
	const inYears = sql`${Number.isInteger(from) ? sql`and year >= ${from}` : sql``} ${Number.isInteger(to) ? sql`and year <= ${to}` : sql``}`;
	const inLanguage = codes ? sql`and lang in (${sql.join(codes.map((c) => sql`${c}`), sql`, `)})` : sql``;
	/** @type {Row[]} */
	let rows;
	try {
		rows = /** @type {any} */ (
			await db.execute(sql`
				select htid, title, author, year, lang, volume,
					case when haystack like ${phrase + ' %'} then 2 when haystack like ${'%' + phrase + '%'} then 3 else 4 end as rank
				from hathi_volume
				where ${sql.join(where, sql` and `)} ${inLanguage} ${inYears}
				order by (htid = ${q.trim()}) desc, rank, length(title), htid
				limit ${SEARCH_LIMIT}`)
		);
	} catch (e) {
		if (missingTable(e)) throw new SourceError(503, NOT_LOADED);
		throw e;
	}
	return rows.map((r) => ({
		id: r.htid,
		title: r.volume ? `${r.title} (${r.volume})` : r.title,
		author: r.author || null,
		detail: [languageName(r.lang), r.year ? String(r.year) : '', r.htid, 'read on HathiTrust; its text cannot be imported yet'].filter(Boolean).join(' · '),
		url: `${SITE}${encodeURIComponent(r.htid)}`,
		tooBig: true,
		...(r.year ? { years: /** @type {[number, number]} */ ([Number(r.year), Number(r.year)]) } : {})
	}));
}

export async function text() {
	throw new SourceError(501, 'The text of a HathiTrust volume cannot be imported yet: HathiTrust retired its Data API in 2024. Read it on HathiTrust instead.');
}
