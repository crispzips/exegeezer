import { SourceError, fetchSource } from './http.js';
import { convertPlay } from './dracor-tei.js';
import { castEntries, speechSpeakers } from './dracor-cast.js';
import { decodeEntities } from './html.js';
import CATALOGUE from './dracor-catalog.json' with { type: 'json' };

/**
 * DraCor, the Drama Corpora Project (dracor.org): about 5,000 plays from Greco-Roman antiquity to the twentieth century in some
 * twenty languages, encoded in TEI, in 25 corpora (French, German, English, Dutch, Russian, Spanish, Italian, Greek, Roman,
 * Shakespeare and more). DraCor is built around a public API ("The public endpoints need no authentication"; its robots.txt
 * disallows nothing), which is what is used here.
 *
 * The search runs over a catalogue of the API's list of plays, baked into `dracor-catalog.json` by `scripts/dracor-catalog.mjs`.
 * A play is fetched whole from the API as TEI (one request), only when someone imports it; the app then keeps a copy of it
 * (see exegeezer.js), so each play is fetched from DraCor once. A play's id here is "corpus/playname", as in its DraCor address.
 * `cast` fetches a play's character list (and who speaks each speech) for multivocal texts. What is left for later: the speaking
 * networks and co-occurrences DraCor also serves.
 */

const NAME = 'DraCor';
const API = 'https://dracor.org/api/v1';
const SITE = 'https://dracor.org/';
const SEARCH_LIMIT = 50;
const MAX_BYTES = 12_000_000;
const PLAY_ID = /^[a-z0-9]{1,12}\/[\w.-]{1,200}$/;

/** DraCor's language tags, where they are not plain ISO 639-1 codes */
const LANGUAGE_NAMES = /** @type {Record<string, string>} */ ({
	fre: 'French',
	ger: 'German',
	spa: 'Spanish',
	greek: 'Ancient Greek',
	grc: 'Ancient Greek',
	'da-no': 'Danish',
	gsw: 'Alsatian',
	yid: 'Yiddish',
	ba: 'Bashkir',
	tt: 'Tatar',
	la: 'Latin'
});
const names = new Intl.DisplayNames(['en'], { type: 'language' });
/** @param {string} code a language tag as DraCor gives it @returns {string} */
export function languageName(code) {
	if (!code) return '';
	if (LANGUAGE_NAMES[code]) return LANGUAGE_NAMES[code];
	try {
		const n = names.of(code);
		return n && n !== code ? n : code;
	} catch {
		return code;
	}
}

/** @typedef {{ name: string, title: string, licence: string, licenceUrl: string, repository: string, commit: string }} Corpus */
/** @typedef {[string, string, string, string, string, number | null, string]} Row name, title, English title, authors, language, year, DraCor id */
/** @typedef {{ id: string, corpus: Corpus, title: string, titleEnglish: string, author: string, language: string, year: number | null, dracorId: string, order: number, haystack: string }} Entry */

/** lower case, without accents, so "moliere" finds "Molière" @param {string} s */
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
	/** @type {Entry[]} */
	const list = [];
	for (const { corpus, plays } of /** @type {{ corpus: Corpus, plays: Row[] }[]} */ (CATALOGUE)) {
		for (const [name, title, titleEnglish, author, language, year, dracorId] of plays) {
			list.push({
				id: `${corpus.name}/${name}`,
				corpus,
				title,
				titleEnglish,
				author,
				language,
				year,
				dracorId,
				order: list.length,
				haystack: plain([title, titleEnglish, author, corpus.title, languageName(language), name, dracorId].join(' '))
			});
		}
	}
	built = { entries: list, byId: new Map(list.map((e) => [e.id, e])) };
	return built;
}

/** The languages the plays are in, most plays first, for a filter. @returns {Promise<{ language: string, texts: number }[]>} */
export async function languages() {
	/** @type {Map<string, number>} */
	const counts = new Map();
	for (const e of entries().entries) {
		const l = languageName(e.language);
		if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
	}
	return [...counts].map(([language, texts]) => ({ language, texts })).sort((a, b) => b.texts - a.texts);
}

/**
 * @param {string} q words from a title, author or corpus, or a play's address ("ger/lessing-nathan-der-weise") or DraCor id ("ger000369")
 * @param {{ language?: string, from?: number, to?: number }} [options] language: a name as `languages` gives it; from, to: plays dated within these years
 * @returns {Promise<import('./index.js').SourceResult[]>}
 */
export async function search(q, { language, from, to } = {}) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	const typed = q.trim().toLowerCase();
	return entries()
		.entries.filter(
			(e) =>
				(!language || languageName(e.language) === language) &&
				(!Number.isInteger(from) || (e.year ?? Infinity) >= /** @type {number} */ (from) || e.year === null) &&
				(!Number.isInteger(to) || (e.year ?? -Infinity) <= /** @type {number} */ (to) || e.year === null) &&
				(e.id === typed || e.dracorId === typed || words.every((w) => e.haystack.includes(w)))
		)
		.map((e) => {
			const t = plain(e.title);
			const order = e.id === typed || e.dracorId === typed ? 0 : t === words.join(' ') ? 1 : t.startsWith(words[0] ?? '') ? 2 : t.includes(words[0] ?? '') ? 3 : 4;
			return { e, order };
		})
		.sort((a, b) => a.order - b.order || a.e.title.length - b.e.title.length || a.e.order - b.e.order)
		.slice(0, SEARCH_LIMIT)
		.map(({ e }) => ({
			id: e.id,
			title: e.title,
			author: e.author || null,
			detail: [languageName(e.language), e.corpus.title, e.year ? String(e.year) : '', e.titleEnglish && e.titleEnglish !== e.title ? e.titleEnglish : ''].filter(Boolean).join(' · '),
			url: `${SITE}${e.corpus.name}/${e.id.split('/')[1]}`,
			...(e.year !== null ? { years: /** @type {[number, number]} */ ([e.year, e.year]) } : {})
		}));
}

/** @param {string} s */
const words = (s) => decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/**
 * What a play's own header says about its licence (the corpus's is only a general statement, and plays differ within a corpus).
 * @param {string} xml a whole TEI file (only its header is read)
 * @returns {{ title: string, licence: string, licenceUrl: string, edition: string }}
 */
export function readHeader(xml) {
	const end = xml.search(/<text[\s>]/);
	const head = end < 0 ? xml.slice(0, 60000) : xml.slice(0, end);
	const stmt = /<publicationStmt\b[\s\S]*?<\/publicationStmt>/.exec(head)?.[0] ?? '';
	const licence = /<licence\b([^>]*)>([\s\S]*?)<\/licence>/.exec(head) ?? /<licence\b([^>]*)\/>/.exec(head);
	return {
		title: words(/<titleStmt\b[\s\S]*?<title\b[^>]*>([\s\S]*?)<\/title>/.exec(head)?.[1] ?? ''),
		licence: words(licence?.[2] ?? ''),
		licenceUrl: /\btarget="([^"]*)"/.exec(licence?.[1] ?? '')?.[1] ?? '',
		edition: words(/<sourceDesc\b[\s\S]*?<\/sourceDesc>/.exec(head)?.[0] ?? stmt).slice(0, 400)
	};
}

/** @param {string} id a play's address in DraCor: its corpus and its name, as in "ger/lessing-nathan-der-weise" */
export async function text(id) {
	if (!PLAY_ID.test(id)) throw new SourceError(400, `That is not a ${NAME} play.`);
	const entry = entries().byId.get(id);
	if (!entry) throw new SourceError(404, `${NAME} has no such play.`);
	const [corpus, name] = id.split('/');
	const xml = await fetchSource(`${API}/corpora/${corpus}/plays/${encodeURIComponent(name)}/tei`, {
		as: 'text',
		timeoutMs: 60000,
		maxBytes: MAX_BYTES,
		label: NAME,
		headers: { Accept: 'application/xml, text/xml;q=0.9, */*;q=0.5' }
	});
	const { body, stage } = convertPlay(xml);
	if (body.length < 40) throw new SourceError(502, `${NAME}'s file for this play has no text in it that could be read.`);
	const header = readHeader(xml);
	const title = entry.title || header.title;
	// the licence a play's header gives is the one that holds; failing that, its corpus's; failing that, none is stated
	const licence = header.licence || header.licenceUrl || entry.corpus.licence;
	const licenceUrl = header.licenceUrl || (header.licence ? '' : entry.corpus.licenceUrl);
	const stated = !!licence;
	return {
		title,
		notes: [
			`Read whole from DraCor's TEI file for this play (${entry.dracorId}, in the ${entry.corpus.title}). Each speech is a paragraph, the speaker in bold; the lines of verse are run on, parted by " / "; stage directions are in italics. Notes, page and line marks and the title page were left out; an act or scene the file does not name is headed by its number.`,
			...(stage ? [] : ['The file has no stage directions.']),
			...(stated ? [] : ['DraCor states no licence for this play: check its page on dracor.org before using it elsewhere.'])
		],
		body,
		details: {
			source: NAME,
			sourceUrl: `${SITE}${corpus}/${name}`,
			title,
			author: entry.author,
			published: entry.year ? String(entry.year) : '',
			publisher: 'DraCor (Drama Corpora Project)',
			citation: [entry.corpus.title, header.edition ? `edition: ${header.edition}` : ''].filter(Boolean).join(' · '),
			identifier: `${NAME} ${entry.dracorId}`,
			license: stated ? `${licence}${licenceUrl && !licence.includes(licenceUrl) ? ` (${licenceUrl})` : ''}` : '',
			rights: stated
				? `Licence as given in this play's own TEI header on DraCor${header.licence ? '' : ' (or, where it gives none, its corpus)'}: credit DraCor, the corpus (${entry.corpus.title}) and its encoders and editors, and keep to the licence's terms (some corpora allow only non-commercial use, or ask that copies be shared alike).`
				: `DraCor states no licence for this play or its corpus (${entry.corpus.title}); the plays are mostly in the public domain, but its encoding may not be.`,
			language: languageName(entry.language)
		}
	};
}

/**
 * A play's characters and who speaks each speech, for making its paragraphs multivocal: the API's character list (names, sex,
 * whether it is a group) joined with the TEI's cast list (role and description), and the speaker of each speech in order.
 * Two requests; asked for only when a play is deposited.
 * @param {string} id a play's address in DraCor, "corpus/playname"
 * @returns {Promise<{ characters: { id: string, name: string, sex: string, isGroup: boolean, role: string, description: string, words: number }[], speakers: string[][] }>}
 */
export async function cast(id) {
	if (!PLAY_ID.test(id)) throw new SourceError(400, `That is not a ${NAME} play.`);
	const [corpus, name] = id.split('/');
	const base = `${API}/corpora/${corpus}/plays/${encodeURIComponent(name)}`;
	const [xml, list] = await Promise.all([
		fetchSource(`${base}/tei`, { as: 'text', timeoutMs: 60000, maxBytes: MAX_BYTES, label: NAME, headers: { Accept: 'application/xml, text/xml;q=0.9, */*;q=0.5' } }),
		fetchSource(`${base}/characters`, { as: 'json', timeoutMs: 60000, maxBytes: MAX_BYTES, label: NAME, headers: { Accept: 'application/json' } })
	]);
	const entries = castEntries(xml);
	if (!Array.isArray(list)) throw new SourceError(502, `${NAME} gave no character list for this play.`);
	return {
		characters: list.map((c) => ({
			id: String(c.id),
			name: String(c.name ?? c.id),
			sex: String(c.sex ?? 'UNKNOWN'),
			isGroup: c.isGroup === true,
			role: entries.get(c.id)?.role ?? '',
			description: entries.get(c.id)?.description ?? '',
			words: Number(c.numOfWords) || 0
		})),
		speakers: speechSpeakers(xml)
	};
}
