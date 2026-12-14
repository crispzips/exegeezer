import { SourceError, fetchSource } from './http.js';
import { convertTei } from './gretil.js';
import CATALOGUE from './sarit-catalog.json' with { type: 'json' };

/**
 * SARIT (Search and Retrieval of Indic Texts): about 85 Sanskrit texts as TEI files on GitHub, mostly under CC BY-SA, among them
 * the Mahābhārata (the Southern recension in Devanagari), the Brahmapurāṇa and Skandapurāṇa, the Manusmṛti, the Arthaśāstra,
 * Carakasaṃhitā and Suśrutasaṃhitā, the Nyāya and Buddhist epistemology texts of Dharmakīrti and his school.
 *
 * The text is read from the sarit/SARIT-corpus repository at one fixed commit, so a text fetched today is the text fetched next
 * year. Its titles, authors, credits and licence come from each file's own TEI header, baked into `sarit-catalog.json` by
 * `scripts/sarit-catalog.mjs`. A text is one file read whole, except the Mahābhārata (38 MB), which is one text per parvan: the
 * catalogue holds each parvan's byte range and GitHub is asked for just those bytes. The TEI is read as GRETIL's is (`convertTei`).
 */

const NAME = 'SARIT';
const REPOSITORY = 'sarit/SARIT-corpus';
/** the corpus's commit when the catalogue was built */
const COMMIT = '1eac9ee0b055c8d11147edac4a75c76008ccc363';
const RAW = `https://raw.githubusercontent.com/${REPOSITORY}/${COMMIT}/`;
const BLOB = `https://github.com/${REPOSITORY}/blob/${COMMIT}/`;
const SEARCH_LIMIT = 50;
const MAX_BYTES = 12_500_000;

/** @typedef {{ id: string, file: string, title: string, author: string, language: string, script: string, licence: string, credits: string, edition: string, size: number, alt?: string, part?: { n: string, start: number, end: number } }} Row */
/** @typedef {Row & { order: number, haystack: string }} Entry */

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
	const list = /** @type {Row[]} */ (CATALOGUE).map((r, order) => ({
		...r,
		order,
		haystack: plain(
			[r.title, r.author, r.alt ?? '', r.credits, r.language, r.script, r.id].join(' ')
		)
	}));
	built = { entries: list, byId: new Map(list.map((e) => [e.id, e])) };
	return built;
}

/** @param {number} bytes */
const kb = (bytes) =>
	bytes < 1_000_000
		? `${Math.max(1, Math.round(bytes / 1000))} KB`
		: `${(bytes / 1_000_000).toFixed(1)} MB`;

/** @param {Entry} e */
const licenceOf = (e) => (e.licence ? `CC ${e.licence}` : 'not stated in the file’s header');

/**
 * @param {string} q words from a title, author, credit or script (diacritics need not be typed), or a file name like `manusmrti`
 * @returns {Promise<import('./index.js').SourceResult[]>}
 */
export async function search(q) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	const id = q.trim().toLowerCase();
	return (
		entries()
			.entries.filter(
				(e) => e.id.toLowerCase() === id || words.every((w) => e.haystack.includes(w))
			)
			.map((e) => {
				const t = plain(e.title);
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
			// the parts of one text stay in their own order
			.sort(
				(a, b) =>
					a.order - b.order ||
					(a.e.part && b.e.part && a.e.file === b.e.file
						? a.e.order - b.e.order
						: a.e.title.length - b.e.title.length || a.e.order - b.e.order)
			)
			.slice(0, SEARCH_LIMIT)
			.map(({ e }) => ({
				id: e.id,
				title: e.title,
				author: e.author || null,
				detail: [
					e.language,
					e.script,
					kb(e.size),
					e.credits ? `input by ${e.credits.split('; ').slice(0, 2).join(', ')}` : ''
				]
					.filter(Boolean)
					.join(' · '),
				url: BLOB + encodeURIComponent(e.file)
			}))
	);
}

/** @param {string} id a file name without `.xml` like `manusmrti`, or `file:NN` for one part of a large file */
export async function text(id) {
	if (!/^[\w.-]{1,120}(:\d{1,3})?$/.test(id))
		throw new SourceError(400, `That is not a ${NAME} text.`);
	const entry = entries().byId.get(id);
	if (!entry) throw new SourceError(404, `${NAME} has no such text.`);
	const url = RAW + encodeURIComponent(entry.file);
	let xml;
	if (entry.part) {
		// one division of a very large file: only its bytes are fetched, and put in a file of their own
		const slice = await fetchSource(url, {
			as: 'text',
			timeoutMs: 120000,
			maxBytes: MAX_BYTES,
			label: 'GitHub',
			range: [entry.part.start, entry.part.end - 1]
		});
		xml = `<TEI><text><body>${slice}</body></text></TEI>`;
	} else {
		xml = await fetchSource(url, {
			as: 'text',
			timeoutMs: 120000,
			maxBytes: MAX_BYTES,
			label: 'GitHub'
		});
	}
	const { body } = convertTei(xml, entry.title);
	if (body.length < 40)
		throw new SourceError(
			502,
			`${NAME}'s file for this text has no text in it that could be read.`
		);
	const script =
		entry.script === 'IAST' ? 'IAST transliteration' : entry.script || 'its original script';
	return {
		title: entry.title,
		notes: [
			`Read ${entry.part ? `one division (${entry.alt || entry.part.n}) of` : 'whole from'} SARIT’s TEI file ${entry.file}, as kept in the ${REPOSITORY} repository on GitHub (commit ${COMMIT.slice(0, 7)}). Page marks, notes and variant readings were left out. The text is in ${script}.${entry.part ? ' The whole work is too large to import at once, so it is imported one parvan at a time.' : ''}`
		],
		body,
		details: {
			source: NAME,
			sourceUrl: BLOB + encodeURIComponent(entry.file),
			title: entry.title,
			author: entry.author,
			publisher: 'SARIT: Search and Retrieval of Indic Texts',
			citation: [entry.credits ? `text prepared by ${entry.credits}` : '', entry.edition]
				.filter(Boolean)
				.join(' · '),
			identifier: entry.id,
			license: entry.licence
				? `${licenceOf(entry)} (SARIT)`
				: 'No licence stated in the file (SARIT)',
			rights: entry.licence
				? `SARIT distributes this e-text under a Creative Commons ${entry.licence.replace('BY-SA', 'Attribution-ShareAlike')} licence, as the file’s header states: credit SARIT and the people named as having prepared the text, and share alike. Commercial use is allowed under this licence.`
				: 'This file’s header does not state a licence. SARIT’s general terms are not known to cover it; treat it as restricted to private study until that is checked.',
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
	for (const e of entries().entries)
		if (e.author && !out.has(e.author))
			out.set(e.author, { author: e.author, language: e.language });
	return [...out.values()];
}
