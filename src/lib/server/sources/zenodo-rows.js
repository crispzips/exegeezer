/**
 * Zenodo records as rows of the `zenodo_record` table, and the choice of the file to read from a record.
 * Shared by the loader script (`scripts/zenodo-catalogue.mjs`) and the Zenodo adapter; it touches no database and no network.
 */

export const MAX_BYTES = 9_000_000;
/** a PDF is far bigger than the text in it, and is read in memory, so it may be larger, but not without limit */
export const MAX_PDF_BYTES = 30_000_000;
/** the file kinds that can be read, in the order they are preferred */
export const KINDS = /** @type {const} */ (['md', 'txt', 'html', 'pdf']);
/** @type {Record<string, (typeof KINDS)[number]>} */
const EXTENSIONS = { md: 'md', markdown: 'md', txt: 'txt', text: 'txt', html: 'html', htm: 'html', pdf: 'pdf' };

/** @param {string} key a file name @returns {(typeof KINDS)[number] | null} */
export const kindOf = (key) => EXTENSIONS[key.split('.').pop()?.toLowerCase() ?? ''] ?? null;

/** @param {string} key a file name @param {number} size */
export const withinCap = (key, size) => size > 0 && size <= (kindOf(key) === 'pdf' ? MAX_PDF_BYTES : MAX_BYTES);

/** @typedef {{ key: string, size: number }} ZFile */

/**
 * The file of a record to import: of the readable ones, the preferred kind, then the largest (the whole text, not a sample).
 * @param {ZFile[]} files @returns {ZFile | null}
 */
export function pickFile(files) {
	const readable = files.filter((f) => kindOf(f.key) && withinCap(f.key, f.size));
	readable.sort(
		(a, b) =>
			KINDS.indexOf(/** @type {any} */ (kindOf(a.key))) -
				KINDS.indexOf(/** @type {any} */ (kindOf(b.key))) || b.size - a.size
	);
	return readable[0] ?? null;
}

/** lower case, without accents or apostrophes, so "godel" finds "Gödel" @param {string} s */
export const plain = (s) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/['’‘`]/g, '')
		.toLowerCase();

/**
 * @typedef {{ recid: number, fileKey: string, kind: string, size: number, title: string, author: string, year: number | null,
 *   lang: string, license: string, rtype: string, haystack: string }} ZRecord
 * `haystack` is what a search looks in: title, authors and the record id, plain.
 */

/**
 * One hit of Zenodo's records API as a catalogue row, or null where it is not one to keep: not openly accessible, no file that
 * can be read, no title.
 * @param {any} hit
 * @returns {ZRecord | null}
 */
export function rowOf(hit) {
	const m = hit?.metadata ?? {};
	if (m.access_right && m.access_right !== 'open') return null;
	const recid = Number(hit?.id);
	const file = pickFile(hit?.files ?? []);
	const title = String(m.title ?? '').replace(/\s+/g, ' ').trim();
	if (!Number.isSafeInteger(recid) || !file || !title) return null;
	const author = (m.creators ?? [])
		.map((/** @type {any} */ c) => String(c?.name ?? '').trim())
		.filter(Boolean)
		.slice(0, 20)
		.join('; ');
	const year = /^\d{4}/.test(String(m.publication_date ?? '')) ? Number(String(m.publication_date).slice(0, 4)) : null;
	return {
		recid,
		fileKey: file.key,
		kind: /** @type {string} */ (kindOf(file.key)),
		size: file.size,
		title,
		author,
		year,
		lang: String(m.language ?? ''),
		license: String(m.license?.id ?? ''),
		rtype: String(m.resource_type?.type ?? ''),
		haystack: plain(`${title} ${author} ${recid}`)
	};
}
