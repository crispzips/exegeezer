import { SourceError, fetchSource } from './http.js';

/**
 * The Open Islamicate Texts Initiative corpus (OpenITI): some 14,000 Arabic and Persian texts, mostly premodern, kept in
 * the OpenITI/RELEASE repository on GitHub, a release at a time.
 *
 * Search looks through the release's metadata file (one TSV, a row per text version), which can be narrowed to a language.
 * A text is only ever imported whole: it is one plain file in OpenITI's "mARkdown" (a `#META#` header, then `### | Heading`
 * lines for sections, `#` for the start of a paragraph and `~~` for a line continuing the paragraph above), read in one request
 * and turned into Markdown headings and paragraphs.
 */

const NAME = 'OpenITI';
const REPOSITORY = 'OpenITI/RELEASE';
const RAW = `https://raw.githubusercontent.com/${REPOSITORY}/HEAD/`;
const METADATA_DIR = `https://api.github.com/repos/${REPOSITORY}/contents/metadata`;
/** used when GitHub's file list cannot be read */
const FALLBACK_METADATA = 'metadata/OpenITI_metadata_2025-1-9.tsv';
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;
const SEARCH_LIMIT = 50;
/** characters; an Arabic character is about two bytes, and a file over 30 MB is refused by the fetch */
const MAX_CHARS = 15_000_000;
const MAX_BYTES = 32_000_000;
const LICENCE = 'CC BY-NC-SA 4.0 (the OpenITI corpus; the texts come from other open digital libraries, named in each text’s identifier)';
const RIGHTS = 'The OpenITI corpus is published under a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 licence: credit it, do not use it commercially, and share alike. OpenITI asks users to cite the files they use (the identifier) and to report errors to the project.';

/** languages the metadata names by ISO code */
const LANGUAGES = /** @type {Record<string, string>} */ ({ ara: 'Arabic', per: 'Persian', ota: 'Ottoman Turkish', aze: 'Azerbaijani', heb: 'Hebrew', urd: 'Urdu', eng: 'English' });

/**
 * @typedef {{ id: string, title: string, titleAr: string, author: string, authorAr: string, date: number, language: string, source: string,
 *   chars: number, path: string, annotated: boolean, primary: boolean, ocr: boolean, tags: string, haystack: string }} Entry
 */

/** @type {{ at: number, entries: Entry[] } | null} */
let catalog = null;
/** @type {Promise<Entry[]> | null} */
let loading = null;

/** lower case, without accents, Arabic vowel marks, tatweel or the ʿayn and hamza of transliteration, so "abd" finds "ʿAbd" @param {string} s */
const plain = (s) => s.normalize('NFD').replace(/[̀-ًͯ-ْـ]/g, '').replace(/[ʿʾʻʼ'’‘`]/g, '').toLowerCase();

/** the language a text is mainly in, from its ISO code(s) (`per,ara` is Persian with some Arabic) @param {string} codes @returns {string} */
const languageName = (codes) => LANGUAGES[codes.split(',')[0].trim()] ?? 'Other';

/** the first name of an author or title, where the metadata gives several joined with " :: " @param {string} s */
const first = (s) => s.split(' :: ')[0].trim();

/** @returns {Promise<string>} the path of the newest metadata file in the repository */
async function metadataPath() {
	try {
		const files = await fetchSource(METADATA_DIR, { timeoutMs: 20000, label: 'GitHub' });
		const tsv = /** @type {{ name: string, path: string }[]} */ (files).filter((f) => /^OpenITI_metadata_[\d-]+\.tsv$/.test(f.name)).map((f) => f.path).sort();
		if (tsv.length) return tsv[tsv.length - 1];
	} catch {
		// GitHub limits anonymous clients; the release this was written against will do
	}
	return FALLBACK_METADATA;
}

/** @param {string} tsv @returns {Entry[]} */
function parse(tsv) {
	const lines = tsv.split(/\r?\n/);
	const head = lines[0].split('\t');
	const col = Object.fromEntries(head.map((h, i) => [h, i]));
	for (const need of ['version_uri', 'language', 'title_lat', 'author_lat', 'local_path', 'char_length']) {
		if (!(need in col)) throw new SourceError(502, `${NAME} sent a metadata file that was not understood.`);
	}
	/** @type {Entry[]} */
	const out = [];
	for (let i = 1; i < lines.length; i++) {
		if (!lines[i]) continue;
		const f = lines[i].split('\t');
		const get = (/** @type {string} */ k) => (f[col[k]] ?? '').trim();
		const path = get('local_path');
		const id = get('version_uri');
		if (!id || !path.startsWith('data/')) continue; // a book split into parts has no file of its own
		const title = first(get('title_lat')) || first(get('book')) || id;
		const author = first(get('author_lat_shuhra') || get('author_lat')) || get('author_from_uri');
		const titleAr = first(get('title_ar'));
		const authorAr = first(get('author_ar'));
		const ext = path.split('/').pop()?.split('.').pop() ?? '';
		out.push({
			id,
			title,
			titleAr,
			author,
			authorAr,
			date: Number(get('date')) || 0,
			language: languageName(get('language')) || 'Other',
			source: id.split('.').pop()?.replace(/\d.*$/, '') ?? '',
			chars: Number(get('char_length')) || 0,
			path,
			annotated: ext === 'completed' || ext === 'mARkdown',
			primary: get('status') === 'pri',
			ocr: get('uncorrected_OCR') === 'True',
			tags: get('tags'),
			haystack: plain(`${title} ${titleAr} ${author} ${authorAr} ${get('book')} ${id} ${languageName(get('language'))}`)
		});
	}
	return out;
}

/** Every text version of the latest release. */
async function entries() {
	if (catalog && Date.now() - catalog.at < CATALOG_TTL_MS) return catalog.entries;
	loading ??= (async () => {
		try {
			const tsv = await fetchSource(`${RAW}${await metadataPath()}`, { as: 'text', maxBytes: 40_000_000, timeoutMs: 90000, label: 'GitHub' });
			const list = parse(tsv);
			catalog = { at: Date.now(), entries: list };
			return list;
		} catch (err) {
			if (catalog) return catalog.entries; // an old list is better than none
			throw err;
		} finally {
			loading = null;
		}
	})();
	return loading;
}

/** The languages the corpus has texts in, most texts first, for a filter. @returns {Promise<{ language: string, texts: number }[]>} */
export async function languages() {
	/** @type {Map<string, number>} */
	const counts = new Map();
	for (const e of await entries()) counts.set(e.language, (counts.get(e.language) ?? 0) + 1);
	return [...counts].map(([language, texts]) => ({ language, texts })).sort((a, b) => b.texts - a.texts);
}

/** a length for a result: " · 364,000 characters" @param {number} chars */
const length = (chars) => (chars ? ` · ${chars < 1_000_000 ? `${Math.max(1, Math.round(chars / 1000))}K` : `${(chars / 1_000_000).toFixed(1)}M`} characters` : '');

/** @param {number} date died, in the Islamic calendar */
const died = (date) => (date ? ` · d. ${date} AH` : '');

/**
 * @param {string} q
 * @param {{ language?: string }} [options] language: only texts in this language (as `languages` names it)
 */
export async function search(q, { language } = {}) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	return (await entries())
		.filter((e) => (!language || e.language === language) && words.every((w) => e.haystack.includes(w)))
		// the versions the corpus itself calls primary, and the ones with a structure, come first
		.sort((a, b) => Number(b.primary) - Number(a.primary) || Number(b.annotated) - Number(a.annotated) || Number(a.ocr) - Number(b.ocr))
		.slice(0, SEARCH_LIMIT)
		.map((e) => {
			const tooBig = e.chars > MAX_CHARS;
			const note = [e.annotated ? 'annotated' : '', e.ocr ? 'uncorrected OCR' : '', e.primary ? '' : 'secondary version', tooBig ? 'too large to import' : ''].filter(Boolean).join(', ');
			return {
				id: e.id,
				title: e.titleAr ? `${e.title} (${e.titleAr})` : e.title,
				author: e.author ? (e.authorAr ? `${e.author} (${e.authorAr})` : e.author) : null,
				detail: `${e.language}${died(e.date)} · ${e.source}${length(e.chars)}${note ? ` · ${note}` : ''}`,
				url: `https://github.com/${REPOSITORY}/blob/HEAD/${e.path}`,
				...(tooBig ? { tooBig: true } : {})
			};
		});
}

/** @param {string} s */
const clean = (s) =>
	s
		.replace(/\bPageV\d+P\d+\b/g, '') // page numbers
		.replace(/\bms[A-Za-z]*\d+\b/g, '') // milestones
		.replace(/%~%/g, ' / ') // the break between the halves of a line of verse
		.replace(/\s+/g, ' ')
		.trim();

/**
 * OpenITI mARkdown as Markdown. `### | Title` is a heading (one more `|` for each level deeper), `#` begins a paragraph,
 * `~~` continues the paragraph above; the header, a bare `### $` and the editorial tags are left out.
 * @param {string} src @returns {string}
 */
export function toMarkdown(src) {
	const end = src.indexOf('#META#Header#End#');
	const lines = (end >= 0 ? src.slice(end + '#META#Header#End#'.length) : src).split(/\r?\n/);
	/** @type {string[]} */
	const out = [];
	/** @type {string | null} */
	let para = null;
	const flush = () => {
		if (para && para.trim()) out.push(para);
		para = null;
	};
	for (const raw of lines) {
		const line = raw.trim();
		if (!line) continue;
		const h = /^###\s*(\|+)\s*(.*)$/.exec(line);
		if (h) {
			flush();
			const title = clean(h[2].replace(/^\|[A-Z]+\|\s*/, ''));
			if (title) out.push(`${'#'.repeat(Math.min(h[1].length, 6))} ${title}`);
			continue;
		}
		if (/^###/.test(line)) {
			flush(); // a division with no title
			continue;
		}
		// `#` starts a paragraph (a verse line is `# # …` or `# | …`); `~~`, with or without a `#` before it, continues the paragraph above
		const body = line.replace(/^(?:#+\s*)+/, '');
		if (body.startsWith('~~')) {
			para = `${para ?? ''} ${body.slice(2)}`;
			continue;
		}
		flush();
		para = body.replace(/^\|\s*/, '');
	}
	flush();
	// a text whose shallowest heading is `##` still starts at the top level
	const shallowest = Math.min(6, ...out.map((p) => /^(#+) /.exec(p)?.[1].length ?? 6));
	return out.map((p) => (p.startsWith('#') ? p.slice(shallowest - 1) : clean(p))).filter((p) => p.replace(/^#+\s*/, '')).join('\n\n');
}

/** @param {string} id the text version's URI, like `0257IbnCabdHakam.FutuhMisr.Shamela0011404-ara1` */
export async function text(id) {
	if (!/^[\w.-]{3,200}$/.test(id)) throw new SourceError(400, `That is not an ${NAME} text.`);
	const entry = (await entries()).find((e) => e.id === id);
	if (!entry) throw new SourceError(404, `${NAME} has no such text.`);
	if (entry.chars > MAX_CHARS) throw new SourceError(413, 'That text is too large to import.');
	const src = await fetchSource(`${RAW}${entry.path.split('/').map(encodeURIComponent).join('/')}`, { as: 'text', maxBytes: MAX_BYTES, timeoutMs: 120000, label: 'GitHub' });
	const body = toMarkdown(src);
	if (body.length < 40) throw new SourceError(422, 'That text came back empty.');
	return {
		title: entry.title,
		notes: [`Read whole from the ${NAME} release repository on GitHub (${entry.path}).${entry.ocr ? ' This version is uncorrected OCR, so expect errors.' : ''}`],
		body,
		details: {
			source: NAME,
			sourceUrl: `https://github.com/${REPOSITORY}/blob/HEAD/${entry.path}`,
			title: entry.titleAr ? `${entry.title} (${entry.titleAr})` : entry.title,
			titleEnglish: entry.title,
			author: entry.authorAr ? `${entry.author} (${entry.authorAr})` : entry.author,
			authorEnglish: entry.author,
			citation: entry.date ? `Author died ${entry.date} AH` : '',
			identifier: entry.id,
			license: LICENCE,
			rights: RIGHTS,
			language: entry.language
		}
	};
}

/**
 * The distinct authors of the whole corpus, as an import's details would name them (for pre-importing their personae).
 * `matchYears` is the year the author died, from the Islamic year the metadata gives, for finding the right person on
 * Wikidata; it is not kept with the persona.
 * @returns {Promise<{ author: string, authorEnglish: string, language: string, matchYears?: string }[]>}
 */
export async function catalogAuthors() {
	/** @type {Map<string, { author: string, authorEnglish: string, language: string, matchYears?: string }>} */
	const out = new Map();
	for (const e of await entries()) {
		if (!e.author) continue;
		const author = e.authorAr ? `${e.author} (${e.authorAr})` : e.author;
		if (out.has(author)) continue;
		// an Islamic year to a Gregorian one, to within a year
		const ce = e.date ? Math.round(e.date * 0.970229 + 621.5744) : 0;
		out.set(author, { author, authorEnglish: e.author, language: e.language, ...(ce ? { matchYears: `lived:????..${String(ce).padStart(4, '0')}` } : {}) });
	}
	return [...out.values()];
}
