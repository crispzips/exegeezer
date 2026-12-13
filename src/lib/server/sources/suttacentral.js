import { SourceError, fetchSource } from './http.js';

/**
 * SuttaCentral's translations of the early Buddhist texts (suttas, vinaya, abhidhamma), kept in the suttacentral/bilara-data
 * repository on GitHub (its `published` branch: the finished work), under a CC0 dedication.
 *
 * Bilara keeps one JSON file per text and kind of data: `translation/<language>/<translator>/<sutta|vinaya|abhidhamma>/…/<uid>_translation-….json`
 * maps a segment id (`dn22:1.2`) to its text, and `html/<root language>/…/<uid>_html.json` holds, for the same segment ids, the
 * markup around each (`<p>{}`, `<h3>{}</h3>`, a verse line, the end of a paragraph). A "text" here is one sutta (or a range of
 * verses, or a vinaya rule) in one translation, imported whole: the markup tells where the paragraphs and headings are.
 *
 * Search looks through a list of every translation file, made from one GitHub tree request (cached 12 h). English titles are read
 * from SuttaCentral's name files for the main collections only (a handful of small requests), so other texts are found by
 * their number (`mn 1`, `sn 12.2`), collection, translator or language.
 * Not included: the root texts (Pāli, Chinese; their licence has not been checked), comments, variant readings, blurbs, the site's own words.
 */

const NAME = 'SuttaCentral';
const REPOSITORY = 'suttacentral/bilara-data';
const BRANCH = 'published';
const RAW = `https://raw.githubusercontent.com/${REPOSITORY}/${BRANCH}/`;
const TREE = `https://api.github.com/repos/${REPOSITORY}/git/trees/${BRANCH}?recursive=1`;
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;
const SEARCH_LIMIT = 50;
const MAX_BYTES = 6_000_000;
const LICENCE = 'CC0 1.0 (public domain dedication; all translations supported by SuttaCentral)';
const RIGHTS = 'SuttaCentral’s translations are dedicated to the public domain under the Creative Commons CC0 licence (bilara-data LICENSE.md). No credit is required, but it is courteous to name the translator and SuttaCentral.';

/** the collections whose English titles are read (a name file each); the rest are found by number */
const TITLED = ['dn', 'mn', 'sn', 'an', 'kp', 'dhp', 'ud', 'iti', 'snp', 'thag', 'thig'];

/** what a collection's number prefix stands for */
const COLLECTIONS = /** @type {Record<string, string>} */ ({
	dn: 'Dīgha Nikāya (Long Discourses)',
	mn: 'Majjhima Nikāya (Middle Discourses)',
	sn: 'Saṁyutta Nikāya (Linked Discourses)',
	an: 'Aṅguttara Nikāya (Numbered Discourses)',
	kp: 'Khuddakapāṭha (Short Passages)',
	dhp: 'Dhammapada',
	ud: 'Udāna (Inspired Utterances)',
	iti: 'Itivuttaka (As It Was Said)',
	snp: 'Sutta Nipāta',
	thag: 'Theragāthā (Verses of the Senior Monks)',
	thig: 'Therīgāthā (Verses of the Senior Nuns)',
	ma: 'Madhyama Āgama (Middle Discourses, Chinese)',
	da: 'Dīrgha Āgama (Long Discourses, Chinese)',
	sa: 'Saṁyukta Āgama (Linked Discourses, Chinese)',
	ea: 'Ekottarika Āgama (Numbered Discourses, Chinese)'
});

/**
 * @typedef {{ id: string, uid: string, label: string, lang: string, language: string, author: string, translator: string, kind: string,
 *   collection: string, path: string, title: string, rank: number, haystack: string }} Entry
 */

/** @type {{ at: number, entries: Entry[], html: Map<string, string> } | null} */
let catalog = null;
/** @type {Promise<{ entries: Entry[], html: Map<string, string> }> | null} */
let loading = null;

/** lower case, without accents or the apostrophes of transliteration @param {string} s */
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ʿʾʻʼ'’‘`]/g, '').toLowerCase();

/** `dn22` is "DN 22", `sn12.2` "SN 12.2"; a uid with no number in it stays as it is @param {string} uid */
const labelOf = (uid) => {
	const m = /^([a-z]+)(\d.*)$/.exec(uid);
	return m ? `${m[1].toUpperCase()} ${m[2]}` : uid;
};

/** @param {string} uid */
const collectionOf = (uid, kind = 'sutta') => COLLECTIONS[/^([a-z]+)/.exec(uid)?.[1] ?? ''] ?? (kind === 'vinaya' ? 'Vinaya' : kind === 'abhidhamma' ? 'Abhidhamma' : '');

/** a number to sort uids in reading order: `sn2.10` after `sn2.9`, `an10.1` after `an9.1` @param {string} uid */
const natural = (uid) => uid.replace(/\d+/g, (n) => n.padStart(6, '0'));

/** @param {string} file @returns {Promise<Record<string, any>>} an empty list if the file cannot be read: names are a nicety */
async function lookup(file) {
	try {
		return await fetchSource(`${RAW}${file}`, { timeoutMs: 30000, maxBytes: 3_000_000, label: 'GitHub' });
	} catch {
		return {};
	}
}

/** English titles by uid, for the collections in TITLED. @param {Set<string>} present the name files the repository has @returns {Promise<Map<string, string>>} */
async function englishTitles(present) {
	/** @type {Map<string, string>} */
	const titles = new Map();
	const files = TITLED.map((p) => `translation/en/sujato/name/sutta/${p}-name_translation-en-sujato.json`).filter((f) => present.has(f));
	for (let i = 0; i < files.length; i += 4) {
		const parts = await Promise.all(files.slice(i, i + 4).map(lookup));
		for (const part of parts) {
			for (const [key, value] of Object.entries(part)) {
				const uid = /^[^:]+:\d+\.(.+)$/.exec(key)?.[1];
				if (uid && typeof value === 'string' && value.trim()) titles.set(uid, value.trim());
			}
		}
	}
	return titles;
}

/** Every translation of the `published` branch, and where each text's markup is. */
async function load() {
	const tree = await fetchSource(TREE, { timeoutMs: 90000, maxBytes: 60_000_000, label: 'GitHub' });
	if (!Array.isArray(tree?.tree)) throw new SourceError(502, `${NAME} sent a file list that was not understood.`);
	/** @type {{ path: string, type: string }[]} */
	const files = tree.tree;
	const present = new Set(files.map((f) => f.path));
	const [authors, languages, titles] = await Promise.all([lookup('_author.json'), lookup('_language.json'), englishTitles(present)]);

	/** @type {Map<string, string>} markup files by uid; the Pāli edition of the Mahāsaṅgīti first */
	const html = new Map();
	/** @param {string} path */
	const htmlRank = (path) => (path.startsWith('html/pli/ms/') ? 0 : path.startsWith('html/pli/') ? 1 : 2);
	/** @type {Entry[]} */
	const entries = [];
	const seen = new Set();
	for (const f of files) {
		if (f.type !== 'blob') continue;
		const h = /^html\/(?:pli|lzh|pra|san)\/[^/]+\/(?:sutta|vinaya|abhidhamma)\/(?:.*\/)?([^/]+)_html\.json$/.exec(f.path);
		if (h) {
			const old = html.get(h[1]);
			if (!old || htmlRank(f.path) < htmlRank(old)) html.set(h[1], f.path);
			continue;
		}
		const t = /^translation\/([^/]+)\/([^/]+)\/(sutta|vinaya|abhidhamma)\/(?:.*\/)?([^/]+)_translation-\1-\2\.json$/.exec(f.path);
		if (!t) continue; // the site's own words, blurbs, name lists
		const [, lang, author, kind, uid] = t;
		const id = `${lang}/${author}/${uid}`;
		if (seen.has(id)) continue;
		seen.add(id);
		const language = languages[lang]?.name ?? lang;
		const translator = authors[author]?.name ?? author;
		const title = titles.get(uid) ?? '';
		const collection = collectionOf(uid, kind);
		entries.push({
			id,
			uid,
			label: labelOf(uid),
			lang,
			language,
			author,
			translator,
			kind,
			collection,
			path: f.path,
			title,
			rank: lang === 'en' ? 0 : 1,
			haystack: plain(`${uid} ${labelOf(uid)} ${title} ${collection} ${translator} ${author} ${language} ${kind}`)
		});
	}
	if (!entries.length) throw new SourceError(502, `${NAME} sent a file list with no translations in it.`);
	return { entries, html };
}

/** Every translation, and where each text's markup is. */
async function index() {
	if (catalog && Date.now() - catalog.at < CATALOG_TTL_MS) return catalog;
	loading ??= (async () => {
		try {
			const made = await load();
			catalog = { at: Date.now(), ...made };
			return made;
		} catch (err) {
			if (catalog) return catalog; // an old list is better than none
			throw err;
		} finally {
			loading = null;
		}
	})();
	await loading;
	return /** @type {NonNullable<typeof catalog>} */ (catalog);
}

/** The languages there are translations in, most texts first, for a filter. @returns {Promise<{ language: string, texts: number }[]>} */
export async function languages() {
	/** @type {Map<string, number>} */
	const counts = new Map();
	for (const e of (await index()).entries) counts.set(e.language, (counts.get(e.language) ?? 0) + 1);
	return [...counts].map(([language, texts]) => ({ language, texts })).sort((a, b) => b.texts - a.texts);
}

/** @param {Entry} e */
const suttaUrl = (e) => `https://suttacentral.net/${encodeURIComponent(e.uid)}/${e.lang}/${e.author}`;

/**
 * @param {string} q a number (`mn 1`, `sn12.2`), or words from a title, collection, translator or language
 * @param {{ language?: string }} [options] language: only translations in this language (as `languages` names it)
 */
export async function search(q, { language } = {}) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	const uid = plain(q).replace(/\s+/g, '');
	return (await index()).entries
		.filter((e) => (!language || e.language === language) && (e.uid === uid || words.every((w) => e.haystack.includes(w))))
		// the number asked for first, then English, then in reading order
		.map((e) => ({ e, order: e.uid === uid ? 0 : e.uid.startsWith(uid) ? 1 : 2 }))
		.sort((a, b) => a.order - b.order || a.e.rank - b.e.rank || (natural(a.e.uid) < natural(b.e.uid) ? -1 : natural(a.e.uid) > natural(b.e.uid) ? 1 : a.e.author < b.e.author ? -1 : 1))
		.slice(0, SEARCH_LIMIT)
		.map(({ e }) => ({
			id: e.id,
			title: e.title ? `${e.label}: ${e.title}` : e.label,
			author: e.translator,
			detail: [e.language, e.collection || e.kind].filter(Boolean).join(' · '),
			url: suttaUrl(e)
		}));
}

/**
 * Bilara's segments as Markdown, using the markup file (`<p>{}` opens a paragraph, `{}</p>` closes one, `<h3>{}</h3>` is a heading,
 * a `verse-line` is a line of verse) or, where there is none, the segment ids alone (`1.0` is a heading, the rest is grouped by its
 * first number). The text's own title (and the line naming its collection above it) is returned apart.
 * @param {Record<string, string>} segments translated text by segment id
 * @param {Record<string, string> | null} markup the markup around each, by segment id
 * @returns {{ title: string, division: string, body: string }}
 */
export function toMarkdown(segments, markup) {
	/** @type {string[]} */
	const out = [];
	let para = '';
	let title = '';
	/** @type {string[]} */
	const heads = [];
	const flush = () => {
		if (para.trim()) out.push(para.trim());
		para = '';
	};
	/** @type {{ key: string, text: string, level: number, tpl: string }[]} */
	const items = [];
	for (const [key, raw] of Object.entries(segments)) {
		const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
		const tpl = markup?.[key] ?? '';
		const rest = key.slice(key.indexOf(':') + 1);
		const top = /^0\.\d+$/.test(rest);
		if (markup) {
			if (/class='(?:sutta|range)-title'/.test(tpl) && /<h1/.test(tpl)) {
				title = text;
				continue;
			}
			if (top) {
				if (text) heads.push(text);
				continue;
			}
		} else if (top) {
			if (text) heads.push(text);
			continue;
		}
		items.push({ key: rest, text, level: 0, tpl });
		const h = /<h([1-6])\b/.exec(tpl);
		if (markup && h) items[items.length - 1].level = Number(h[1]);
		else if (!markup && /^\d+\.0(?:\.\d+)?$/.test(rest)) items[items.length - 1].level = 2;
	}
	if (!title) title = heads[heads.length - 1] ?? '';
	const division = heads.length > 1 ? heads[0] : '';
	// the heading levels the text uses, shallowest first, become 1, 2, 3 (a text with only `h2` and `h4` has two levels)
	const used = [...new Set(items.filter((i) => i.level && i.text).map((i) => i.level))].sort((a, b) => a - b);
	let group = '';
	for (const { key, text, level, tpl } of items) {
		if (level) {
			flush();
			if (text) out.push(`${'#'.repeat(used.indexOf(level) + 1)} ${text}`);
			continue;
		}
		if (markup) {
			const before = tpl.split('{}')[0];
			const after = tpl.includes('{}') ? tpl.slice(tpl.indexOf('{}') + 2) : '';
			if (/<(?:p|blockquote)\b/.test(before)) flush();
			if (text) para += `${para ? (/verse-line/.test(tpl) ? ' / ' : ' ') : ''}${text}`;
			if (/<\/(?:p|blockquote)>/.test(after)) flush();
		} else {
			const g = key.split('.')[0];
			if (g !== group) flush();
			group = g;
			if (text) para += `${para ? ' ' : ''}${text}`;
		}
	}
	flush();
	return { title, division, body: out.join('\n\n') };
}

/** @param {string} id a translation's id, like `en/sujato/dn22` (language, translator, number) */
export async function text(id) {
	if (!/^[\w-]{1,12}\/[\w-]{1,40}\/[\w.-]{1,80}$/.test(id)) throw new SourceError(400, `That is not a ${NAME} text.`);
	const { entries, html } = await index();
	const entry = entries.find((e) => e.id === id);
	if (!entry) throw new SourceError(404, `${NAME} has no such text.`);
	const markupPath = html.get(entry.uid);
	const [segments, markup] = await Promise.all([
		fetchSource(`${RAW}${entry.path.split('/').map(encodeURIComponent).join('/')}`, { maxBytes: MAX_BYTES, timeoutMs: 60000, label: 'GitHub' }),
		markupPath ? fetchSource(`${RAW}${markupPath.split('/').map(encodeURIComponent).join('/')}`, { maxBytes: MAX_BYTES, timeoutMs: 60000, label: 'GitHub' }).catch(() => null) : null
	]);
	if (!segments || typeof segments !== 'object') throw new SourceError(502, `${NAME} sent a text that was not understood.`);
	const made = toMarkdown(segments, markup && typeof markup === 'object' ? markup : null);
	const title = made.title || entry.title || entry.label;
	return {
		title,
		notes: [`Read whole from the ${NAME} bilara-data repository on GitHub (${entry.path}).${markup ? '' : ' Its markup file could not be read, so the paragraphs are grouped by segment number.'}`],
		body: made.body,
		details: {
			source: NAME,
			sourceUrl: suttaUrl(entry),
			title,
			author: entry.translator,
			citation: [entry.label, made.division || entry.collection].filter(Boolean).join(', '),
			identifier: entry.id,
			license: LICENCE,
			rights: RIGHTS,
			language: entry.language
		}
	};
}

/**
 * The distinct translators of the whole catalogue (the authors an import's details name), for pre-importing their personae.
 * @returns {Promise<{ author: string, language: string }[]>}
 */
export async function catalogAuthors() {
	/** @type {Map<string, { author: string, language: string }>} */
	const out = new Map();
	for (const e of (await index()).entries) if (e.translator && !out.has(e.translator)) out.set(e.translator, { author: e.translator, language: e.language });
	return [...out.values()];
}
