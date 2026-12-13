import { SourceError, fetchSource, sleep } from './http.js';
import { htmlToMarkdown } from './html.js';
import { xmlToHtml } from './xml.js';
import { fileFor, fileIndex } from './perseusFiles.js';

/**
 * The Perseus Digital Library's Greek, Latin and other classical texts, from the Scaife Viewer (scaife.perseus.org),
 * which serves them by CTS URN (Canonical Text Services: `urn:cts:greekLit:tlg0059.tlg002.perseus-grc2` is one edition
 * of Plato's Apology; a passage adds `:17`).
 *
 * Search looks through the library's catalogue (one JSON file listing every text), which can be narrowed to a language.
 * A text is only ever imported whole, and its own divisions (a book, a section) become its section levels, lines of verse
 * and paragraphs of prose one paragraph each. Where the text is a TEI XML file in one of the Perseus repositories on GitHub
 * (perseusFiles.js) it is read from that file in a single request; otherwise (or if GitHub will not answer) it is put
 * together from the Scaife Viewer: its table of contents lists the top-level passages, each fetched as TEI XML.
 */

const NAME = 'Perseus Digital Library';
const BASE = 'https://scaife.perseus.org';
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;
/** a text with more top-level passages than this is too long to fetch in one go */
const PASSAGE_LIMIT = 200;
const TIME_BUDGET_MS = 150_000;
const SEARCH_LIMIT = 50;
const FALLBACK_LICENCE = 'CC BY-SA 4.0 (the Perseus Digital Library’s texts; an individual text may say otherwise)';
const RIGHTS = 'Texts of the Perseus Digital Library (Tufts University) and Open Greek and Latin are shared under a Creative Commons Attribution-ShareAlike 4.0 licence unless a text says otherwise: credit them and share alike.';
/** namespace, text group, work and version: `urn:cts:greekLit:tlg0059.tlg002.perseus-grc2` */
const URN = /^urn:cts:[A-Za-z]+:[\w-]+\.[\w-]+\.[\w-]+$/;
/** languages the catalogue names by code */
const LANGUAGES = /** @type {Record<string, string>} */ ({ deu: 'German', ger: 'German', fre: 'French', ita: 'Italian', spa: 'Spanish', ara: 'Arabic', cop: 'Coptic', far: 'Farsi', quc: "K'iche'", mul: 'Several languages' });

/**
 * @typedef {{ urn: string, author: string, work: string, label: string, description: string, kind: string, language: string, haystack: string }} Entry
 */

/** @type {{ at: number, entries: Entry[] } | null} */
let catalog = null;

/** @param {any} t one text of the catalogue @returns {string} */
function languageOf(t) {
	if (String(t.urn).startsWith('urn:cts:perslit:')) return 'Persian'; // the Persian Digital Library's texts name no language
	const h = String(t.human_lang ?? '');
	if (h && h !== 'None' && /^[A-Z]/.test(h)) return h;
	return LANGUAGES[h] ?? LANGUAGES[t.lang] ?? 'Other';
}

/** Every text in the library, with its author's and work's names. */
async function entries() {
	if (catalog && Date.now() - catalog.at < CATALOG_TTL_MS) return catalog.entries;
	const data = await fetchSource(`${BASE}/library/json/`, { maxBytes: 20_000_000, timeoutMs: 60000, label: NAME });
	if (!Array.isArray(data?.texts)) throw new SourceError(502, `${NAME} sent something that was not understood.`);
	/** @type {Map<string, string>} */
	const names = new Map();
	for (const g of data.text_groups ?? []) names.set(g.urn, g.label);
	for (const w of data.works ?? []) names.set(w.urn, w.label);
	/** @type {Entry[]} */
	const list = data.texts.map((/** @type {any} */ t) => {
		const [, , , id] = String(t.urn).split(':');
		const [group, work] = id.split('.');
		const prefix = String(t.urn).split(':').slice(0, 3).join(':');
		const author = names.get(`${prefix}:${group}`) ?? '';
		const workName = names.get(`${prefix}:${group}.${work}`) ?? t.label;
		const language = languageOf(t);
		return {
			urn: t.urn,
			author,
			work: workName,
			label: t.label,
			description: t.description ?? '',
			kind: t.kind ?? 'edition',
			language,
			haystack: `${author} ${workName} ${t.label} ${t.description ?? ''} ${language} ${t.kind ?? ''}`.toLowerCase()
		};
	});
	catalog = { at: Date.now(), entries: list };
	return list;
}

/** The languages the library has texts in, most texts first, for a filter. @returns {Promise<{ language: string, texts: number }[]>} */
export async function languages() {
	/** @type {Map<string, number>} */
	const counts = new Map();
	for (const e of await entries()) counts.set(e.language, (counts.get(e.language) ?? 0) + 1);
	return [...counts].map(([language, texts]) => ({ language, texts })).sort((a, b) => b.texts - a.texts);
}

/** a file's size for a result: " · 240 KB", or nothing when not known @param {number | undefined} bytes */
const size = (bytes) => (bytes ? ` · ${bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`}` : '');

/**
 * @param {string} q
 * @param {{ language?: string }} [options] language: only texts in this language (as `languages` names it)
 */
export async function search(q, { language } = {}) {
	const words = q.toLowerCase().split(/\s+/).filter(Boolean);
	const files = await fileIndex();
	return (await entries())
		.filter((e) => (!language || e.language === language) && words.every((w) => e.haystack.includes(w)))
		.slice(0, SEARCH_LIMIT)
		.map((e) => ({
			id: e.urn,
			title: e.work,
			author: e.author || null,
			detail: `${e.language} ${e.kind}${size(files.get(e.urn.split(':')[3])?.size)}${e.description ? ` · ${e.description.slice(0, 140)}` : ''}`,
			url: `${BASE}/library/${e.urn}/`
		}));
}

/** @param {string} s */
const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** a division that is part of the text (as opposed to the edition or translation as a whole) */
const DIVISION = /\b(?:type|subtype)="(?:textpart|section|chapter|book|poem|speech)"/;

/**
 * Give each division of the text (a TEI `div` of type "textpart") a heading of its own: "Book 1", "Section 17".
 * Nested divisions get deeper headings. Older files use `div1`, `div2`... for the same.
 * @param {string} xml
 */
function withHeadings(xml) {
	/** @type {boolean[]} */
	const stack = [];
	return xml.replace(/<(div[1-6]?)\b([^>]*?)(\/?)>|<\/(div[1-6]?)>/g, (tag, name, attrs, selfClosing, closing) => {
		if (closing) {
			stack.pop();
			return tag;
		}
		if (selfClosing) return tag;
		const part = /^div[1-6]$/.test(name) ? !/\btype="(?:edition|translation|commentary)"/.test(attrs) : DIVISION.test(attrs);
		stack.push(part);
		if (!part) return tag;
		const subtype = /\ssubtype="([^"]*)"/.exec(attrs)?.[1] ?? /\stype="([^"]*)"/.exec(attrs)?.[1] ?? '';
		const n = /\sn="([^"]*)"/.exec(attrs)?.[1] ?? '';
		const words = `${subtype === 'textpart' ? '' : subtype.charAt(0).toUpperCase() + subtype.slice(1)} ${n}`.trim();
		return words ? `${tag}<ex-h l="${stack.filter(Boolean).length}">${escapeXml(words)}</ex-h>` : tag;
	});
}

/** @param {string} xml TEI @returns {string} Markdown */
function toMarkdown(xml) {
	const html = xmlToHtml(withHeadings(xml), (name, attrs) => {
		switch (name) {
			case 'ex-h':
				return `h${Math.min(Number(attrs.l) || 1, 6)}`;
			case 'l':
			case 'p':
			case 'head':
			case 'speaker':
			case 'stage':
			case 'ab':
				return 'p';
			case 'emph':
				return 'em';
			// notes, deletions, the original of a regularised word, and the header are not the text
			case 'note':
			case 'del':
			case 'sic':
			case 'orig':
			case 'surplus':
			case 'teiHeader':
				return null;
			default:
				return '';
		}
	});
	return htmlToMarkdown(html, { baseLevel: 1 });
}

/** The words of a whole TEI file: its body, without the header. @param {string} xml */
function bodyOf(xml) {
	const start = xml.search(/<body[\s>]/);
	const end = xml.lastIndexOf('</body>');
	return start >= 0 && end > start ? xml.slice(start, end) : '';
}

/** @param {string} xml a TEI file's header @returns {string} the licence it states */
function licenceIn(xml) {
	const m = /<licence\b([^>]*)>([\s\S]*?)<\/licence>/.exec(xml.slice(0, xml.search(/<\/teiHeader>/) + 1 || 20000));
	if (!m) return '';
	const target = /target="([^"]*)"/.exec(m[1])?.[1];
	const words = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
	return [words, target].filter(Boolean).join(' ');
}

/** @param {string} id a CTS URN naming one edition or translation */
export async function text(id) {
	if (!URN.test(id)) throw new SourceError(400, `That is not a ${NAME} text.`);
	const file = await fileFor(id);
	if (file) {
		try {
			return await fromFile(id, file);
		} catch (err) {
			// GitHub would not answer, or the file is not shaped as expected: the Scaife Viewer has the same text
			if (err instanceof SourceError && err.status === 400) throw err;
		}
	}
	return fromScaife(id);
}

/** @param {string} id @param {import('./perseusFiles.js').TextFile} file */
export async function fromFile(id, file) {
	const xml = await fetchSource(file.url, { as: 'text', maxBytes: 30_000_000, timeoutMs: 90000, label: 'GitHub' });
	const body = toMarkdown(bodyOf(xml));
	if (body.length < 40) throw new SourceError(422, 'That text came back empty.');
	const entry = (await entries().catch(() => [])).find((e) => e.urn === id);
	const work = entry?.work ?? id;
	return {
		title: work,
		notes: [`Read whole from the Perseus repository ${file.repository} on GitHub (${file.path}).`],
		body,
		details: {
			source: NAME,
			sourceUrl: `https://github.com/${file.repository}/blob/HEAD/${file.path}`,
			title: work,
			titleEnglish: work,
			author: entry?.author ?? '',
			authorEnglish: entry?.author ?? '',
			citation: entry?.description ?? '',
			identifier: id,
			license: licenceIn(xml) || FALLBACK_LICENCE,
			rights: RIGHTS,
			language: entry?.language ?? ''
		}
	};
}

/** @param {string} id */
export async function fromScaife(id) {
	const info = await fetchSource(`${BASE}/library/${id}/json/`, { label: NAME });
	// each entry names a top-level part (a book, a section) by its number; its own `urn` is only the first stretch of it
	const toc = /** @type {any[]} */ (info?.toc ?? []).filter((p) => typeof p?.num === 'string' && /^[\w.-]{1,40}$/.test(p.num));
	if (!toc.length) throw new SourceError(422, `${NAME} lists no passages for that text.`);
	if (toc.length > PASSAGE_LIMIT) throw new SourceError(413, `That text has ${toc.length} top-level passages; texts of more than ${PASSAGE_LIMIT} are too long to fetch whole.`);

	const started = Date.now();
	/** @type {string[]} */
	const parts = [];
	for (const p of toc) {
		if (Date.now() - started > TIME_BUDGET_MS) throw new SourceError(504, `${NAME} was too slow to fetch the whole text. Try again in a moment.`);
		const md = toMarkdown(await fetchSource(`${BASE}/library/passage/${id}:${p.num}/xml/`, { as: 'text', label: NAME }));
		if (md) parts.push(md);
		await sleep(150);
	}
	const body = parts.join('\n');
	if (body.length < 40) throw new SourceError(422, 'That text came back empty.');

	const entry = (await entries().catch(() => [])).find((e) => e.urn === id);
	const work = entry?.work ?? info?.label ?? id;
	return {
		title: work,
		notes: [`Fetched whole from ${NAME}, ${toc.length} top-level passages (${toc[0].label ?? 'part'} ${toc[0].num} to ${toc[toc.length - 1].num}).`],
		body,
		details: {
			source: NAME,
			sourceUrl: `${BASE}/library/${id}/`,
			title: work,
			author: entry?.author ?? '',
			citation: info?.description ?? '',
			identifier: id,
			license: FALLBACK_LICENCE,
			rights: RIGHTS,
			language: entry?.language ?? ''
		}
	};
}

/**
 * The distinct authors of the whole catalogue, as an import's details would name them (for pre-importing their personae).
 * @returns {Promise<{ author: string, authorEnglish: string, language: string }[]>}
 */
export async function catalogAuthors() {
	/** @type {Map<string, { author: string, authorEnglish: string, language: string }>} */
	const out = new Map();
	for (const e of await entries()) if (e.author && !out.has(e.author)) out.set(e.author, { author: e.author, authorEnglish: e.author, language: e.language });
	return [...out.values()];
}
