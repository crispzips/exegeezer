import { SourceError, fetchSource } from './http.js';
import { decodeEntities, htmlToMarkdown } from './html.js';
import CATALOGUE from './standard-ebooks-catalog.json' with { type: 'json' };

/**
 * Standard Ebooks: about 1,500 public-domain books, carefully edited, typeset and proofread, most of them in English.
 *
 * Its robots.txt asks automated agents to leave the book text and download pages alone, and its OPDS catalog and bulk downloads
 * are for Patrons. So the search runs over a catalogue of its public list of ebooks (`standard-ebooks-catalog.json`, built by
 * `scripts/standard-ebooks-catalogue.mjs`), and a book is read from the project's own repository on GitHub
 * (github.com/standardebooks, one repository per book, the XHTML its ebook is made from), only when someone imports it.
 * Nothing is fetched from standardebooks.org beyond the catalogue; the links shown to people are for them to follow.
 */

const NAME = 'Standard Ebooks';
const SITE = 'https://standardebooks.org/ebooks/';
const RAW = 'https://raw.githubusercontent.com/standardebooks/';
const SEARCH_LIMIT = 50;
const MAX_FILES = 400;
const MAX_BYTES = 9_000_000;
const PARALLEL = 6;
/** the parts of an ebook that are about the ebook, not the work */
const FURNITURE = /^(?:titlepage|imprint|colophon|uncopyright|halftitlepage|loi)\.xhtml$/;

/** @typedef {[string, string, string]} Row path, title, authors joined with "; " */
/** @typedef {{ id: string, title: string, author: string, order: number, haystack: string }} Entry */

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
	built ??= /** @type {Row[]} */ (CATALOGUE).map(([id, title, author], order) => ({ id, title, author, order, haystack: plain(`${title} ${author}`) }));
	return built;
}

/**
 * @param {string} q words from a title or author
 * @returns {Promise<import('./index.js').SourceResult[]>}
 */
export async function search(q) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	const phrase = words.join(' ');
	return entries()
		.filter((e) => words.every((w) => e.haystack.includes(w)))
		.map((e) => {
			const t = plain(e.title);
			// titles that are the words, begin with them, hold them, then the rest
			const rank = t === phrase ? 0 : t.startsWith(phrase) ? 1 : t.includes(phrase) ? 2 : 3;
			return { e, rank };
		})
		.sort((a, b) => a.rank - b.rank || a.e.title.length - b.e.title.length || a.e.order - b.e.order)
		.slice(0, SEARCH_LIMIT)
		.map(({ e }) => ({
			id: e.id,
			title: e.title,
			author: e.author || null,
			detail: [e.id.split('/').length > 2 ? 'translated' : '', 'Standard Ebooks'].filter(Boolean).join(' · '),
			url: `${SITE}${e.id}`
		}));
}

/** @param {string} s */
const strip = (s) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/**
 * What an ebook's package file (content.opf) says: its title, makers, language, date, rights, the files of its text in reading order.
 * @param {string} opf
 */
export function readPackage(opf) {
	/** @param {string} tag */
	const all = (tag) => [...opf.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => strip(m[1])).filter(Boolean);
	/** @type {Map<string, string>} */
	const hrefs = new Map();
	for (const m of opf.matchAll(/<item\s[^>]*>/g)) {
		const id = /\bid="([^"]*)"/.exec(m[0])?.[1];
		const href = /\bhref="([^"]*)"/.exec(m[0])?.[1];
		if (id && href) hrefs.set(id, href);
	}
	const files = [...opf.matchAll(/<itemref\s[^>]*idref="([^"]*)"/g)]
		.map((m) => hrefs.get(m[1]))
		.filter((h) => !!h && /^text\/[^/]+\.xhtml$/.test(h) && !FURNITURE.test(h.slice(5)));
	return {
		title: all('dc:title')[0] ?? '',
		authors: all('dc:creator'),
		language: all('dc:language')[0] ?? '',
		date: all('dc:date')[0]?.slice(0, 4) ?? '',
		rights: all('dc:rights')[0] ?? '',
		words: Number(/property="schema:wordCount">(\d+)</.exec(opf)?.[1]) || 0,
		files: /** @type {string[]} */ (files)
	};
}

/**
 * One file of an ebook as Markdown. Headings keep the depth they have in the book (a chapter inside a part stays below it);
 * a note reference becomes its number in brackets and a note's way back is dropped.
 * @param {string} xhtml
 */
export function toMarkdown(xhtml) {
	const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(xhtml)?.[1] ?? xhtml;
	const cleaned = body
		.replace(/<a\s[^>]*epub:type="[^"]*backlink[^"]*"[^>]*>[\s\S]*?<\/a>/g, '')
		.replace(/<a\s[^>]*epub:type="[^"]*noteref[^"]*"[^>]*>([\s\S]*?)<\/a>/g, ' [$1]')
		// a note is a paragraph that begins with its number; any other list item that holds paragraphs holds their text
		.replace(/<li\s[^>]*\bid="note-(\d+)"[^>]*>([\s\S]*?)<\/li>/g, (_, n, inner) => `<p>[${n}] ${inner.replace(/<\/?p\b[^>]*>/g, ' ')}</p>`)
		.replace(/<li\b([^>]*)>([\s\S]*?)<\/li>/g, (_, attrs, inner) => `<li${attrs}>${inner.replace(/<\/?p\b[^>]*>/g, ' ')}</li>`)
		.replace(/<img\b[^>]*>/g, '');
	const level = Math.min(6, ...[...cleaned.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1])));
	return htmlToMarkdown(cleaned, { baseLevel: Math.max(2, level) })
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/** @param {string} id a path such as "jane-austen/pride-and-prejudice" */
export async function text(id) {
	const entry = entries().find((e) => e.id === id);
	if (!entry) throw new SourceError(404, 'Standard Ebooks has no such book.');
	const base = `${RAW}${id.split('/').join('_')}/master/src/epub/`;
	const pkg = readPackage(await fetchSource(`${base}content.opf`, { as: 'text', label: 'The Standard Ebooks repository' }));
	if (!pkg.files.length) throw new SourceError(404, 'That book has no readable text.');
	if (pkg.files.length > MAX_FILES) throw new SourceError(413, 'That book is too large to import.');

	/** @type {string[]} */
	const parts = new Array(pkg.files.length);
	let size = 0;
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(PARALLEL, pkg.files.length) }, async () => {
			while (next < pkg.files.length) {
				const i = next++;
				const xhtml = await fetchSource(base + pkg.files[i], { as: 'text', maxBytes: MAX_BYTES, timeoutMs: 30000, label: 'The Standard Ebooks repository' });
				size += xhtml.length;
				if (size > MAX_BYTES) throw new SourceError(413, 'That book is too large to import.');
				parts[i] = toMarkdown(xhtml);
			}
		})
	);
	const body = parts.filter(Boolean).join('\n\n');
	if (!body) throw new SourceError(404, 'That book has no readable text.');
	const title = pkg.title || entry.title;
	return {
		title,
		notes: ['From the XHTML of the Standard Ebooks edition, read from its repository on GitHub. Footnote markers are shown as [n], with the notes at the end.'],
		body,
		details: {
			source: NAME,
			sourceUrl: `${SITE}${id}`,
			title,
			author: pkg.authors.join('; ') || entry.author,
			published: pkg.date ? `Standard Ebooks edition of ${pkg.date}` : '',
			publisher: NAME,
			language: pkg.language,
			license: 'Public domain in the USA; Standard Ebooks’ own work is CC0',
			rights: pkg.rights,
			identifier: `${SITE}${id}`
		}
	};
}
