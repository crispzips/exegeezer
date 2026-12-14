/**
 * The Hathifiles (HathiTrust's catalogue dumps) as rows of the `hathi_volume` table.
 * Shared by the loader script (`scripts/hathitrust-catalogue.mjs`) and the search adapter; it touches no database.
 * Columns, in order, as in https://www.hathitrust.org/files/hathifiles/hathi_field_list.txt (checked 2026-12-13).
 */

export const FIELDS = [
	'htid', 'access', 'rights', 'ht_bib_key', 'description', 'source', 'source_bib_num', 'oclc_num', 'isbn', 'issn', 'lccn', 'title',
	'imprint', 'rights_reason_code', 'rights_timestamp', 'us_gov_doc_flag', 'rights_date_used', 'pub_place', 'lang', 'bib_fmt',
	'collection_code', 'content_provider_code', 'responsible_entity_code', 'digitization_agent_code', 'access_profile_code', 'author'
];
const AT = Object.fromEntries(FIELDS.map((f, i) => [f, i]));

/** lower case, without accents or apostrophes, so "godel" finds "Gödel" @param {string} s */
export const plain = (s) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/['’‘`]/g, '')
		.toLowerCase();

/** MARC's own language codes that differ from the ISO 639-2/T codes `Intl.DisplayNames` knows */
const MARC_TO_ISO = { ger: 'deu', fre: 'fra', chi: 'zho', dut: 'nld', gre: 'ell', cze: 'ces', slo: 'slk', rum: 'ron', wel: 'cym', baq: 'eus', ice: 'isl', mac: 'mkd', mao: 'mri', may: 'msa', per: 'fas', tib: 'bod', arm: 'hye', geo: 'kat', bur: 'mya', alb: 'sqi', lat: 'lat' };

/** "ger" as "German"; a code the runtime does not know stays as it is @param {string} code */
export function languageName(code) {
	const iso = /** @type {Record<string, string>} */ (MARC_TO_ISO)[code] ?? code;
	try {
		const n = new Intl.DisplayNames(['en'], { type: 'language' }).of(iso);
		return n && n !== iso ? n : code;
	} catch {
		return code;
	}
}

/** the language codes that `languageName` turns into this name (several codes can share one) @param {string} name @param {string[]} codes */
export const codesNamed = (name, codes) => codes.filter((c) => languageName(c) === name);

/** A title as catalogued ("Pride and prejudice /") without the punctuation that separates its parts @param {string} s */
export const cleanTitle = (s) => s.replace(/\s+/g, ' ').replace(/[\s/:;,=.]+$/, '').trim();

/** "Austen, Jane, 1775-1817." as "Jane Austen (1775-1817)"; anything that is not that shape is kept as given @param {string} s */
export function readableAuthor(s) {
	const a = s.replace(/\s+/g, ' ').replace(/[\s,;.]+$/, '').trim();
	const m = /^([^,]+),\s*([^,(\d][^,]*?)(?:,\s*(\d{1,4}\??\s*B?C?E?-?\s*\d{0,4}\s*B?C?E?\??))?$/.exec(a);
	return m ? `${m[2].trim()} ${m[1].trim()}${m[3] ? ` (${m[3].trim()})` : ''}` : a;
}

/**
 * @typedef {{ htid: string, title: string, author: string, year: number | null, lang: string, volume: string, bibKey: string, haystack: string }} Volume
 * `haystack` is what a search looks in: title, author and the HathiTrust id, plain.
 */

/**
 * One line of a Hathifile as a volume, or null where it is not one to keep: a volume whose rights code is not `pd`
 * (public domain everywhere; `pdus`, public domain in the United States only, is left out), a short or empty line.
 * @param {string} line
 * @returns {Volume | null}
 */
export function parseLine(line) {
	const f = line.split('\t');
	if (f.length < FIELDS.length - 1 || f[AT.rights] !== 'pd') return null;
	const htid = f[AT.htid].trim();
	const title = cleanTitle(f[AT.title] ?? '');
	if (!htid || !title) return null;
	const author = readableAuthor(f[AT.author] ?? '');
	const year = /^\d{4}$/.test(f[AT.rights_date_used] ?? '') ? Number(f[AT.rights_date_used]) : null;
	return {
		htid,
		title,
		author,
		year,
		lang: (f[AT.lang] ?? '').trim(),
		volume: (f[AT.description] ?? '').trim(),
		bibKey: (f[AT.ht_bib_key] ?? '').trim(),
		haystack: plain(`${title} ${author} ${htid}`)
	};
}
