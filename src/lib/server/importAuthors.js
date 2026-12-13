import { OPEN_SOURCES } from '#lib/server/sources/catalog.js';
import { LIMITS } from '#lib/limits.js';
import { formatRanges, parseRanges } from '#lib/personaYears.js';

/** Who an import's details name as authors (see exegeezer.js, which makes their personae). Pure, so it is tested alone. */

/** the most authors one text is given from its details, so a made-up import cannot fill the database with personae */
const MAX_AUTHORS = 10;

/**
 * The details that came from one of our outside libraries (a client could send anything, so nothing else counts).
 * @param {Record<string, string>[] | null | undefined} details
 * @returns {Record<string, string>[]}
 */
export function fromOpenSources(details) {
	const sources = new Set(OPEN_SOURCES.map((s) => s.name));
	return (details ?? []).filter((d) => d?.source && sources.has(d.source));
}

/**
 * The authors a set of imported details names, exactly as written; several authors are separated by a semicolon. Each has the
 * years the details give for it (`authorYears`: one entry per author, in order, separated by semicolons, each entry ranges as
 * `lived:0509..0555,reigned:0552..0555`, see personaYears.js; an author with none has an empty entry).
 * @param {Record<string, string>[] | null | undefined} details
 * @returns {{ name: string, years: import('#lib/personaYears.js').YearRange[], english?: string, englishFrom?: string }[]}
 */
export function authors(details) {
	/** @type {{ name: string, years: import('#lib/personaYears.js').YearRange[], english?: string, englishFrom?: string }[]} */
	const out = [];
	for (const d of fromOpenSources(details)) {
		const years = String(d.authorYears ?? '').split(';');
		// the English forms of the names, in the same order (see english.js)
		const english = String(d.authorEnglish ?? '').split(';');
		const englishFrom = String(d.authorEnglishFrom ?? '').split(';');
		String(d.author ?? '')
			.split(';')
			.forEach((part, i) => {
				const name = part.trim();
				const ranges = parseRanges(years[i] ?? '');
				// the same name with the same years is one author; the same name with other years is another
				if (name && name.length <= LIMITS.name && !out.some((a) => a.name === name && formatRanges(a.years) === formatRanges(ranges))) out.push({ name, years: ranges, ...(english[i]?.trim() ? { english: english[i].trim().slice(0, LIMITS.name), englishFrom: englishFrom[i]?.trim() ?? '' } : {}) });
			});
	}
	return out.slice(0, MAX_AUTHORS);
}

/**
 * Just the names of those authors (a name given twice with different years counts once).
 * @param {Record<string, string>[] | null | undefined} details
 * @returns {string[]}
 */
export function authorNames(details) {
	return [...new Set(authors(details).map((a) => a.name))];
}
