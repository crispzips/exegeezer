import { OPEN_SOURCES } from '#lib/server/sources/catalog.js';
import { LIMITS } from '#lib/limits.js';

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
 * The authors a set of imported details names, exactly as written; several authors are separated by a semicolon.
 * @param {Record<string, string>[] | null | undefined} details
 * @returns {string[]}
 */
export function authorNames(details) {
	/** @type {string[]} */
	const names = [];
	for (const d of fromOpenSources(details)) {
		for (const part of String(d.author ?? '').split(';')) {
			const name = part.trim();
			if (name && name.length <= LIMITS.name && !names.includes(name)) names.push(name);
		}
	}
	return names.slice(0, MAX_AUTHORS);
}

