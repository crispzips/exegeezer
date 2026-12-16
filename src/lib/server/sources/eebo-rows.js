/**
 * The Text Creation Partnership's index (TCP.csv) as rows of the `eebo_text` table, and how its spelling and names are read.
 * Shared by the loader script (`scripts/eebo-catalogue.mjs`) and the search adapter; it touches no database.
 */

/** the index's columns, in order (checked 2026-12-16) */
export const COLUMNS = ['TCP', 'EEBO', 'VID', 'STC', 'Status', 'Author', 'Date', 'Title', 'Terms', 'Pages'];

/**
 * A CSV file as rows of fields: quoted fields may hold commas, line breaks and doubled quotes.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
	/** @type {string[][]} */
	const rows = [];
	/** @type {string[]} */
	let row = [];
	const token = /("(?:[^"]|"")*"|[^",\r\n]*)(,|\r?\n|$)/g;
	const s = text.replace(/^\uFEFF/, '');
	/** @type {RegExpExecArray | null} */
	let m;
	while (token.lastIndex < s.length && (m = token.exec(s))) {
		const [, field, end] = m;
		row.push(field.startsWith('"') ? field.slice(1, -1).replace(/""/g, '"') : field);
		if (end !== ',') {
			rows.push(row);
			row = [];
		}
	}
	if (row.length) rows.push([...row, '']); // the file ended on a comma
	return rows;
}

/**
 * What a search compares: lower case, without accents or apostrophes, and with early printing's spellings folded together
 * (long s as s, "vv" as w, v as u, j as i), so that "wives" finds "VViues" and "Iohn" finds "John".
 * @param {string} s
 */
export const plain = (s) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/['’‘`]/g, '')
		.toLowerCase()
		.replace(/ſ/g, 's')
		.replace(/vv/g, 'w')
		.replace(/v/g, 'u')
		.replace(/j/g, 'i');

/**
 * The dates a catalogued name ends with: "1583-1655?", "1546 or 7-1616", "d. 1364", "b. 1580", "fl. 1592-1597". The years a
 * bishop held a see, "(1539-1549, 1553-1559 : Bonner)", are part of the name and are not these.
 */
const DATES = /,\s*(?:(b\.|d\.|fl\.)\s*(?:ca\.\s*)?(\d{3,4})\??(?:\s*-\s*(\d{3,4})\??)?|(?:ca\.\s*)?(\d{3,4})\??(?:\s+or\s+\d{1,4}\??)?\s*-\s*(?:ca\.\s*)?(\d{3,4})?\??(?:\s+or\s+\d{1,4}\??)?|(\d{1,2})(?:st|nd|rd|th) cent\.?)(?=$|[.,]|\s(?!:))(?![^(]*\))/;

/** what a cataloguer puts after a name that is not part of how the person is called */
const AFTER_NAME = /^(?:Sir|Lady|Captain|Colonel|Mr|Gent|gent|Esq|M\.A|M\.D|D\.D)$/;

/**
 * One author as catalogued ("Aylett, Robert, 1583-1655?") as a name and its years (as personaYears.js writes them).
 * What follows the dates (the title of a work, "attributed name") is not part of the name.
 * @param {string} s
 * @returns {{ name: string, years: string }}
 */
export function readAuthor(s) {
	const whole = s.replace(/\s+/g, ' ').trim();
	const m = DATES.exec(whole);
	let name = (m ? whole.slice(0, m.index) : whole)
		.replace(/[\s,;]+$/, '')
		.replace(/, attributed name\b.*$/, '')
		// a full stop that ends the heading, but not one after an initial
		.replace(/(?<!(?:^|[\s.])\p{Lu})\.$/u, '');
	const parts = name.split(', ');
	const forename = /^\p{Lu}/u.test(parts[1] ?? '') && !/\.\s|\(/.test(parts[0]) && !/\b(?:King|Queen|Emperor|Pope|Saint)\b/.test(name);
	if (forename && (parts.length === 2 || (parts.length === 3 && AFTER_NAME.test(parts[2])))) name = `${parts[1]} ${parts[0]}`;
	let years = '';
	if (m) {
		/** @param {string | undefined} y */
		const year = (y) => (y ? y.padStart(4, '0') : '????');
		const [, mark, marked, until, from, to, century] = m;
		if (mark === 'fl.') years = `flourished:${year(marked)}..${year(until ?? marked)}`;
		else if (mark === 'b.') years = `lived:${year(marked)}..????`;
		else if (mark === 'd.') years = `lived:????..${year(marked)}`;
		else if (century) {
			const within = `${String(Number(century) - 1).padStart(2, '0')}??`;
			years = `flourished:${within}..${within}`;
		} else years = `lived:${year(from)}..${year(to)}`;
	}
	return { name, years };
}

/** All the authors of an index field, which separates them with ".; " @param {string} s */
export const readAuthors = (s) =>
	s
		.split(/;\s+/)
		.map(readAuthor)
		.filter((a) => a.name);

/** The authors' names, as a result list shows them. @param {string} s */
export const authorLine = (s) =>
	readAuthors(s)
		.map((a) => a.name)
		.join('; ');

/**
 * @typedef {{ id: string, eebo: string, stc: string, author: string, date: string, title: string, terms: string, pages: number, haystack: string }} Book
 * `author` is as catalogued (with dates); `haystack` is what a search looks in: title, author, subjects and numbers, plain.
 * The title stays first, so that a search can tell a title that begins with the words from one that only holds them.
 */

/**
 * One row of the index as a book, or null where it is not one to keep. The index also lists the Partnership's Evans (early
 * American, ids N…) and ECCO (eighteenth-century, ids K…) texts, which are left out: early English books are ids A… and B….
 * Its "Status" column is not used: "Restricted" marks the second phase, which was freed in August 2020.
 * @param {string[]} f
 * @returns {Book | null}
 */
export function parseRow(f) {
	if (f.length < COLUMNS.length) return null;
	const [id, eebo, , stc, , author, date, title, terms, pages] = f.map((v) => v.trim());
	if (!/^[AB]\d{5}$/.test(id) || !title) return null;
	return { id, eebo, stc, author, date, title, terms, pages: Number(pages) || 0, haystack: plain([title, author, terms, stc, eebo, id].join(' ')) };
}
