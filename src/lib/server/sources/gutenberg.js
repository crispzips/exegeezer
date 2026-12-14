import { SourceError, fetchSource } from './http.js';
import { reflow } from './reflow.js';
import CATALOGUE from './gutenberg-catalog.json' with { type: 'json' };

/**
 * Project Gutenberg: about 78,000 public-domain texts, most of them in English.
 *
 * Gutenberg's robot-access policy bars automated clients from www.gutenberg.org but invites them to its catalog data and its mirrors.
 * So the search runs over the catalog (`gutenberg-catalog.json`, built from `pg_catalog.csv` by `scripts/gutenberg-catalogue.mjs`),
 * and a text is read from a Gutenberg mirror (see `MIRRORS`), one plain-text file per request, only when someone imports it.
 * Nothing is fetched from www.gutenberg.org; the links shown to people are for them to follow.
 */

const NAME = 'Project Gutenberg';
/**
 * Mirrors from Gutenberg's own list (https://www.gutenberg.org/MIRRORS.ALL) that hold the generated `pg<number>.txt` files, in the order tried.
 * Old Dominion University's answers in about half a second; Gutenberg's own at pglaf.org takes four to sixteen seconds for the same bytes
 * (checked for three books), so it is the fallback. The other mirrors on the list lack the generated files or serve only the old layout,
 * where a book's file name varies (`1342-0.txt`, `1342.txt`, `1342-8.txt`).
 */
const MIRRORS = ['https://mirror.cs.odu.edu/gutenberg-epub/', 'https://gutenberg.pglaf.org/cache/epub/'];
const SITE = 'https://www.gutenberg.org/ebooks/';
const SEARCH_LIMIT = 50;
const MAX_BYTES = 9_000_000;
const RIGHTS =
	'Project Gutenberg texts are in the public domain in the United States. They may still be protected in other countries, so check your own copyright law before using one there. The Project Gutenberg licence and header have been left out of this copy; the work itself is unchanged.';

/** @typedef {[number, string, string, string, number]} Row number, title, authors, language codes joined by ";", year issued */
/** @typedef {{ id: string, title: string, author: string, languages: string[], year: number, order: number, haystack: string }} Entry */

/** lower case, without accents or apostrophes, so "godel" finds "Gödel" @param {string} s */
const plain = (s) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/['’‘`]/g, '')
		.toLowerCase();

/** @type {Entry[] | null} */
let built = null;

function entries() {
	built ??= /** @type {Row[]} */ (CATALOGUE).map(([n, title, author, language, year], order) => ({
		id: String(n),
		title,
		author,
		languages: language.split(';').filter(Boolean),
		year,
		order,
		haystack: plain(`${title} ${author} ${n}`)
	}));
	return built;
}

const names = new Intl.DisplayNames(['en'], { type: 'language' });
/** "fr" as "French"; a code the runtime does not know stays as it is @param {string} code */
const languageName = (code) => {
	try {
		const n = names.of(code);
		return n && n !== code ? n : code;
	} catch {
		return code;
	}
};

/** The languages the texts are in, most texts first, for a filter. @returns {Promise<{ language: string, texts: number }[]>} */
export async function languages() {
	/** @type {Map<string, number>} */
	const counts = new Map();
	for (const e of entries()) for (const l of e.languages.map(languageName)) counts.set(l, (counts.get(l) ?? 0) + 1);
	return [...counts].map(([language, texts]) => ({ language, texts })).sort((a, b) => b.texts - a.texts);
}

/** "Austen, Jane, 1775-1817" as "Jane Austen (1775-1817)"; several authors are kept as given, joined with "; " @param {string} s */
const readableAuthor = (s) =>
	s
		.split(/;\s*/)
		.map((a) => {
			const m = /^([^,]+),\s*([^,(\d][^,]*?)(?:,\s*(\d{1,4}\??\s*B?C?E?-?\s*\d{0,4}\s*B?C?E?\??))?$/.exec(a.trim());
			return m ? `${m[2]} ${m[1]}${m[3] ? ` (${m[3]})` : ''}` : a.trim();
		})
		.filter(Boolean)
		.join('; ');

/**
 * @param {string} q words from a title or author, or a Gutenberg number
 * @param {{ language?: string }} [options] language: only texts in this language (a name as `languages` gives it)
 * @returns {Promise<import('./index.js').SourceResult[]>}
 */
export async function search(q, { language } = {}) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	const number = /^#?(\d{1,6})$/.exec(q.trim())?.[1];
	const phrase = words.join(' ');
	return entries()
		.filter((e) => (!language || e.languages.some((l) => languageName(l) === language)) && (e.id === number || words.every((w) => e.haystack.includes(w))))
		.map((e) => {
			const t = plain(e.title);
			// the number asked for, then titles that are the words, begin with them, hold them, then the rest
			const rank = e.id === number ? 0 : t === phrase ? 1 : t.startsWith(phrase) ? 2 : t.includes(phrase) ? 3 : 4;
			return { e, rank };
		})
		.sort((a, b) => a.rank - b.rank || a.e.title.length - b.e.title.length || a.e.order - b.e.order)
		.slice(0, SEARCH_LIMIT)
		.map(({ e }) => ({
			id: e.id,
			title: e.title,
			author: readableAuthor(e.author) || null,
			detail: [e.languages.map(languageName).join(', '), e.year ? `added ${e.year}` : '', `no. ${e.id}`].filter(Boolean).join(' · '),
			url: `${SITE}${e.id}`
		}));
}

/**
 * A Gutenberg plain-text file without its licence header and footer (the lines between the "*** START OF ..." and "*** END OF ..."
 * marks), and the credit lines that stand before the text proper are kept.
 * @param {string} raw
 */
export function stripBoilerplate(raw) {
	let s = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	const start = /^\*{3}\s*START OF (?:THE |THIS )?PROJECT GUTENBERG[^\n]*\*{3}[^\n]*\n/im.exec(s);
	if (start) s = s.slice(start.index + start[0].length);
	const end = /^\*{3}\s*END OF (?:THE |THIS )?PROJECT GUTENBERG/im.exec(s);
	if (end) s = s.slice(0, end.index);
	return s.trim();
}

/** a line that is only a division of the work: "CHAPTER IV.", "Book Two", "ACT I", "PART 3: The Voyage" */
const DIVISION = /^(?:chapter|book|part|volume|act|scene|canto|section|preface|prologue|epilogue|introduction|contents)\b[^.!?]{0,70}\.?$/i;

/**
 * Plain text as one paragraph per line, with the lines that are plainly divisions of the work made headings.
 * @param {string} text
 */
export function toMarkdown(text) {
	return reflow(text)
		.split('\n')
		.map((p) => (p.length <= 80 && DIVISION.test(p) && !/^(?:contents)\.?$/i.test(p) ? `## ${p.replace(/\.$/, '')}` : p))
		.join('\n');
}

/** @param {string} id a Gutenberg number */
export async function text(id) {
	const entry = entries().find((e) => e.id === id);
	if (!/^\d{1,6}$/.test(id) || !entry) throw new SourceError(404, 'Project Gutenberg has no such text.');
	/** @type {string | undefined} */
	let raw;
	for (const [i, mirror] of MIRRORS.entries()) {
		try {
			raw = await fetchSource(`${mirror}${id}/pg${id}.txt`, { as: 'text', maxBytes: MAX_BYTES, timeoutMs: 40000, label: 'The Project Gutenberg mirror' });
			break;
		} catch (e) {
			// a text that is too large is too large everywhere; anything else, try the next mirror
			if (i === MIRRORS.length - 1 || (e instanceof SourceError && e.status === 413)) throw e;
		}
	}
	if (raw === undefined) throw new SourceError(502, 'The Project Gutenberg mirrors did not answer.');
	const body = toMarkdown(stripBoilerplate(raw));
	if (!body) throw new SourceError(404, 'That text has no readable plain-text version.');
	return {
		title: entry.title,
		notes: ['Plain text from Project Gutenberg. Chapter and part headings were recognised by their wording, so check the structure.'],
		body,
		details: {
			source: NAME,
			sourceUrl: `${SITE}${id}`,
			title: entry.title,
			author: readableAuthor(entry.author),
			published: entry.year ? `Added to Project Gutenberg in ${entry.year}` : '',
			publisher: NAME,
			language: entry.languages.map(languageName).join(', '),
			license: 'Public domain in the USA',
			rights: RIGHTS,
			identifier: `Project Gutenberg no. ${id}`
		}
	};
}
