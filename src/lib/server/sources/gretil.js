import { SourceError, fetchSource } from './http.js';
import { xmlToHtml } from './xml.js';
import { htmlToMarkdown } from './html.js';
import CATALOGUE from './gretil-catalog.json' with { type: 'json' };

/**
 * GRETIL, the Göttingen Register of Electronic Texts in Indian Languages: about 800 Sanskrit texts (Vedas, epics, Purāṇas, kāvya,
 * śāstra, philosophy, Buddhist and Jaina literature), a few in Tibetan and Tamil, as TEI files in IAST transliteration.
 *
 * The text is read from the ambuda-org/gretil clone on GitHub, at one fixed commit, not from GRETIL's own server: the clone holds
 * the same TEI files (a sample of eleven was byte for byte the same), is served by GitHub's CDN, and cannot change under a stored
 * text. Its titles, authors, "input by" credits and categories come from GRETIL's index page, baked into `gretil-catalog.json` by
 * `scripts/gretil-catalog.mjs` (the TEI headers leave the author empty). A text is one file, read whole in one request.
 * Not included: the texts GRETIL has only as old HTML or archives (the Mahābhārata, for one), Pāli and the rest.
 */

const NAME = 'GRETIL';
const REPOSITORY = 'ambuda-org/gretil';
/** the clone's last commit (2022-09-30); a text fetched today is the text fetched next year */
const COMMIT = '96e96220c686c9083d1646f85d5289cf0ab9e9ff';
const RAW = `https://raw.githubusercontent.com/${REPOSITORY}/${COMMIT}/1_sanskr/tei/`;
const ORIGINAL = 'https://gretil.sub.uni-goettingen.de/gretil/corpustei/';
const SEARCH_LIMIT = 50;
const MAX_BYTES = 9_000_000;
/** a paragraph longer than this (a text set as one block of lines) is cut at line ends into pieces about this long */
const LONG_PARAGRAPH = 5000;
const PIECE = 2500;
const LINE_BREAK = '\u2028';
const LICENCE = 'CC BY-NC-SA 4.0 (GRETIL, Göttingen State and University Library; non-commercial)';
const RIGHTS =
	'GRETIL’s e-texts are distributed under a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 licence, as each file’s header states: credit GRETIL and the people named as having input the text, do not use it commercially, and share alike. GRETIL says the texts were provided in good faith that no copyright has been infringed, and removes a file at once if a claim is made.';

/** @typedef {{ file: string, title: string, author: string, inputBy: string, category: string, language: string, size: number }} Row */
/** @typedef {Row & { id: string, order: number, haystack: string }} Entry */

/** lower case, without accents, dots or macrons of transliteration, so "krsna" finds "Kṛṣṇa" @param {string} s */
const plain = (s) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[ʿʾʻʼ'’‘`]/g, '')
		.toLowerCase();

/** @type {{ entries: Entry[], byId: Map<string, Entry> } | null} */
let built = null;

function entries() {
	if (built) return built;
	const list = /** @type {Row[]} */ (CATALOGUE).map((r, order) => {
		const id = r.file.replace(/\.xml$/, '');
		return {
			...r,
			id,
			order,
			haystack: plain([r.title, r.author, r.category, r.inputBy, r.language, id].join(' '))
		};
	});
	built = { entries: list, byId: new Map(list.map((e) => [e.id, e])) };
	return built;
}

/** @param {Entry} e */
const originalUrl = (e) => `${ORIGINAL}${encodeURIComponent(e.file)}`;

/** @param {number} bytes */
const kb = (bytes) =>
	bytes < 1_000_000
		? `${Math.max(1, Math.round(bytes / 1000))} KB`
		: `${(bytes / 1_000_000).toFixed(1)} MB`;

/**
 * @param {string} q words from a title, author, category or credit (diacritics need not be typed), or a file name like `sa_manusmRti`
 * @returns {Promise<import('./index.js').SourceResult[]>}
 */
export async function search(q) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	const id = q.trim().toLowerCase();
	return entries()
		.entries.filter((e) => e.id.toLowerCase() === id || words.every((w) => e.haystack.includes(w)))
		.map((e) => {
			const t = plain(e.title);
			// the file asked for, then titles that are the words, begin with them, hold them, then the rest, shorter titles first
			const order =
				e.id.toLowerCase() === id
					? 0
					: t === words.join(' ')
						? 1
						: t.startsWith(words[0] ?? '')
							? 2
							: t.includes(words[0] ?? '')
								? 3
								: 4;
			return { e, order };
		})
		.sort(
			(a, b) => a.order - b.order || a.e.title.length - b.e.title.length || a.e.order - b.e.order
		)
		.slice(0, SEARCH_LIMIT)
		.map(({ e }) => ({
			id: e.id,
			title: e.title,
			author: e.author || null,
			detail: [
				e.language,
				e.category.replace(/^(Sanskrit|Tibetan|Tamil) › /, ''),
				kb(e.size),
				e.inputBy ? `input by ${e.inputBy}` : ''
			]
				.filter(Boolean)
				.join(' · '),
			url: originalUrl(e)
		}));
}

/** @param {string} s */
const decode = (s) =>
	s
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, '&');

/** @param {string} s text with tags in it */
const stripTags = (s) =>
	decode(
		s
			.replace(/<lb\s*\/?>/gi, '\n')
			.replace(/<[^>]+>/g, ' ')
			.replace(/[ \t]+/g, ' ')
	)
		.replace(/\n\s*\n+/g, '\n')
		.trim();

/**
 * What the TEI header says besides the title: the title itself, the edition the text was typed from, and any notice the file
 * carries beyond GRETIL's own (a copyright line, "no commercial use", a contributor's permission), taken from the old header.
 * @param {string} xml the whole file (only its start is read)
 * @returns {{ title: string, edition: string, notices: string[], licensed: boolean }}
 */
export function readHeader(xml) {
	const end = xml.search(/<text[\s>]/);
	const head = end < 0 ? xml.slice(0, 40000) : xml.slice(0, end);
	const title = stripTags(
		/<titleStmt>[\s\S]*?<title[^>]*>([\s\S]*?)<\/title>/.exec(head)?.[1] ?? ''
	).replace(/\s+/g, ' ');
	const edition = stripTags(/<sourceDesc>([\s\S]*?)<\/sourceDesc>/.exec(head)?.[1] ?? '')
		.replace(/\s+/g, ' ')
		.slice(0, 400);
	const legacy = /<note type="legacyheader">([\s\S]*?)<\/note>/.exec(head)?.[1] ?? '';
	/** @type {string[]} */
	const notices = [];
	for (const raw of stripTags(legacy).split('\n')) {
		const line = raw.replace(/^[\s|%*#]+|[\s|%*#]+$/g, '').replace(/\s+/g, ' ');
		if (
			line.length > 8 &&
			line.length < 300 &&
			/copyright|©|commercial|all rights|permission of use|not be (?:copied|used|redistributed)/i.test(
				line
			) &&
			!notices.includes(line)
		)
			notices.push(line);
	}
	return {
		title,
		edition,
		notices: notices.slice(0, 6),
		licensed: /<licence\s+target="[^"]*by-nc-sa\/4\.0/i.test(head)
	};
}

const KANDAS = ['', 'Bāla', 'Ayodhyā', 'Araṇya', 'Kiṣkindhā', 'Sundara', 'Yuddha', 'Uttara'];

/**
 * The Rāmāyaṇa files mark their sargas (chapters) only in the verses' ids (`R_1.001.001` is kāṇḍa 1, sarga 1, verse 1), with no
 * division or heading, so the kāṇḍas and sargas are put in as divisions with headings of their own; any other text is left as it is.
 * @param {string} src the text part of a file
 */
export function addSargas(src) {
	const verse = /<lg xml:id="(?:R_|Ram_)(\d)[.,](\d+)\.\d+[^"]*"/;
	if (!verse.test(src)) return src;
	const hasKandas = /<div type="kāṇḍa"/.test(src);
	let kanda = '';
	let sarga = '';
	let sargaOpen = false;
	let kandaOpen = false;
	const closeSarga = () => {
		const c = sargaOpen ? '</div>' : '';
		sargaOpen = false;
		return c;
	};
	const kandaHead = (/** @type {string} */ k) => `<head>Kāṇḍa ${k}: ${KANDAS[Number(k)] ?? ''}</head>`;
	const out = src.replace(
		/<div type="kāṇḍa" n="(\d)">|<lg xml:id="(?:R_|Ram_)(\d)[.,](\d+)\.\d+[^"]*"|<\/div>/g,
		(m, divKanda, k, sargaNo) => {
			if (divKanda) {
				const c = closeSarga();
				sarga = '';
				kanda = divKanda;
				return `${c}${m}${kandaHead(divKanda)}`;
			}
			if (k) {
				let pre = '';
				if (k !== kanda && !hasKandas) {
					pre += closeSarga() + (kandaOpen ? '</div>' : '');
					pre += `<div type="kāṇḍa" n="${k}">${kandaHead(k)}`;
					kandaOpen = true;
					kanda = k;
					sarga = '';
				}
				if (sargaNo !== sarga) {
					pre += `${closeSarga()}<div type="sarga" n="${Number(sargaNo)}"><head>Sarga ${Number(sargaNo)}</head>`;
					sargaOpen = true;
					sarga = sargaNo;
				}
				return pre + m;
			}
			// the end of a kāṇḍa: its last sarga ends with it
			return closeSarga() + m;
		}
	);
	return out.replace(/<\/body>/, `${closeSarga()}${kandaOpen ? '</div>' : ''}</body>`);
}

/**
 * A GRETIL TEI file as Markdown: `div`s and `head`s become headings (by how deep the `div`s go), `p` paragraphs, and the lines of a
 * verse (`lg`) one paragraph, joined with " / ". Left out: the header, page and line marks and notes (`note`: page numbers, and a
 * copy of each verse analysed into pādas), all but the first of a passage's variant readings (`rdg`), and the accent marks and
 * other original forms in `orig`, as in GRETIL's own plain-text version.
 * @param {string} xml the whole file
 * @param {string} [title] the text's title, to take out the heading that repeats it
 * @returns {{ body: string, accents: boolean }}
 */
export function convertTei(xml, title = '') {
	const start = xml.search(/<text[\s>]/);
	let src = addSargas(start < 0 ? xml : xml.slice(start));
	// some files set a whole text as one paragraph of lines: keep the line ends to cut it at later
	src = src.replace(/<p\b[^>]*>[\s\S]*?<\/p>/g, (p) => p.replace(/\s*\n\s*/g, LINE_BREAK));
	const accents = /<orig\b/.test(src);
	let seenReading = false;
	let html = xmlToHtml(src, (name, _attrs, ancestors) => {
		switch (name) {
			case 'note':
			case 'orig':
			case 'teiHeader':
			case 'pb':
			case 'fw':
				return null;
			case 'head': {
				const depth = ancestors.filter((a) => a === 'div').length;
				return `h${Math.min(6, Math.max(1, depth))}`;
			}
			case 'p':
			case 'trailer':
			case 'lg':
				return 'p';
			case 'l':
				return 'span';
			case 'list':
				return 'ul';
			case 'item':
				return 'li';
			case 'app':
				seenReading = false;
				return '';
			case 'rdg':
				if (seenReading) return null;
				seenReading = true;
				return '';
			default:
				return '';
		}
	});
	html = html.replace(/<\/span>\s*<span>/g, ' / ').replace(/<\/?span>/g, '');
	const blocks = htmlToMarkdown(html, { baseLevel: 1 })
		.split(/\n{2,}/)
		.map((b) => b.trim())
		.filter(Boolean);
	// the heading that only repeats the text's title is not a section of it
	const head = /^#+\s+(.*)$/.exec(blocks[0] ?? '');
	if (head && title && plain(head[1]) === plain(title)) {
		blocks.shift();
		// what was under it is now the top: the shallowest heading left is a `#`
		const levels = blocks.map((b) => /^(#+)\s/.exec(b)?.[1].length ?? 0).filter(Boolean);
		const up = levels.length ? Math.min(...levels) - 1 : 0;
		if (up > 0)
			for (let i = 0; i < blocks.length; i++)
				blocks[i] = blocks[i].replace(/^#+(?=\s)/, (h) => h.slice(up));
	}
	/** @type {string[]} */
	const out = [];
	for (const b of blocks) {
		if (b.length <= LONG_PARAGRAPH || b.startsWith('#')) {
			out.push(b.split(LINE_BREAK).join(' ').replace(/ {2,}/g, ' ').trim());
			continue;
		}
		// a block too long to read (a text of lines with no paragraphs): cut at a line end, the ends of verse lines included
		const parts = b.split(new RegExp(`( / |${LINE_BREAK})`));
		let piece = '';
		for (let k = 0; k < parts.length; k += 2) {
			const line = parts[k].trim();
			const joint = parts[k - 1] === ' / ' ? ' / ' : ' ';
			if (piece && piece.length + line.length > PIECE) {
				out.push(piece);
				piece = '';
			}
			piece += `${piece ? joint : ''}${line}`;
		}
		if (piece) out.push(piece);
	}
	return { body: out.join('\n\n'), accents };
}

/** @param {string} id a file name without `.xml`, like `sa_manusmRti` */
export async function text(id) {
	if (!/^[\w.,'-]{1,160}$/.test(id)) throw new SourceError(400, `That is not a ${NAME} text.`);
	const entry = entries().byId.get(id);
	if (!entry) throw new SourceError(404, `${NAME} has no such text.`);
	const xml = await fetchSource(`${RAW}${encodeURIComponent(entry.file)}`, {
		as: 'text',
		timeoutMs: 90000,
		maxBytes: MAX_BYTES,
		label: 'GitHub'
	});
	const header = readHeader(xml);
	const title = header.title || entry.title;
	const { body, accents } = convertTei(xml, title);
	if (body.length < 40)
		throw new SourceError(
			502,
			`${NAME}'s file for this text has no text in it that could be read.`
		);
	const rights = [RIGHTS];
	if (header.notices.length)
		rights.push(`This file’s own header adds: ${header.notices.join('; ')}.`);
	if (!header.licensed)
		rights.push(
			'This file’s header does not state the licence; GRETIL’s general terms are assumed.'
		);
	return {
		title,
		notes: [
			`Read whole from GRETIL’s TEI file ${entry.file}, as kept in the ${REPOSITORY} repository on GitHub (commit ${COMMIT.slice(0, 7)}). Page marks, notes and variant readings were left out${accents ? ', and so were the accent marks of the original, as in GRETIL’s own plain-text version' : ''}. The text is in IAST transliteration.`
		],
		body,
		details: {
			source: NAME,
			sourceUrl: originalUrl(entry),
			title,
			author: entry.author,
			publisher: 'GRETIL, SUB Göttingen',
			citation: [
				entry.category,
				entry.inputBy ? `input by ${entry.inputBy}` : '',
				header.edition ? `edition: ${header.edition}` : ''
			]
				.filter(Boolean)
				.join(' · '),
			identifier: entry.id,
			license: LICENCE,
			rights: rights.join(' '),
			language: entry.language
		}
	};
}

/**
 * The distinct authors of the whole catalogue, as an import's details would name them (for pre-importing their personae).
 * @returns {Promise<{ author: string, language: string }[]>}
 */
export async function catalogAuthors() {
	/** @type {Map<string, { author: string, language: string }>} */
	const out = new Map();
	for (const e of entries().entries) if (e.author && !out.has(e.author)) out.set(e.author, { author: e.author, language: e.language });
	return [...out.values()];
}
