import { SourceError, fetchSource } from './http.js';
import SIZES from './kanripo-sizes.json' with { type: 'json' };
import EMPERORS from './kanripo-emperors.json' with { type: 'json' };
import * as compendia from './compendia.js';
import { ID as PEIWEN, blockOf, fileOf, headwordsFor, passageId, passageOf } from './peiwen.js';
import { formatRanges, parseRanges, yearOf } from '../../personaYears.js';

/**
 * The Kanseki Repository (Kanripo, 漢籍リポジトリ): about 10,000 premodern Chinese texts (the classics, histories, masters, collected
 * literature, the Daoist and the Buddhist canons), one GitHub repository per text under github.com/kanripo, which states the
 * texts' licence as CC BY-SA 4.0.
 *
 * The catalogue is the organisation's own `KR-Catalog` repository: `README.org` names the six divisions (經 史 子 集 道 佛) and their
 * categories, and one org-mode file per category (`KR/KR5c.txt`) lists its texts (`*** KR5c0057 老子--`, title-dynasty-author, with the
 * people who made the text, its size and its edition). About a hundred small files, read from raw.githubusercontent.com (which has no
 * API limit) and kept for 12 hours. Search looks through the titles, authors, dynasties and categories (named in Chinese and, as
 * a convenience, in English).
 *
 * A text is a repository: its `Readme.org` lists the chapter files (`KR5c0057_001.txt` …, in the `mandoku` format: `<pb:…>` page
 * marks, `¶` at each line end, `** n title` headings, `#+BEGIN_VERSE` blocks, `# …` comments), which are read in order (a few at a
 * time) from the `master` branch, and assembled into one text. Not included: the alternative arrangements some repositories hold in
 * sub-folders, other branches (witnesses and editions), the notes in the files' comments, and character images.
 */

const NAME = 'Kanripo';
const REPOSITORY = 'kanripo/KR-Catalog';
const CATALOG_RAW = `https://raw.githubusercontent.com/${REPOSITORY}/master/`;
const TEXT_RAW = 'https://raw.githubusercontent.com/kanripo/';
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;
const SEARCH_LIMIT = 50;
const MAX_FILES = 500;
const MAX_TOTAL_BYTES = 12_000_000;
/** what a server-side deposit (`scripts/deposit-kanripo.mjs`, which passes `allowLarge`) may take: the compendia */
const MAX_FILES_LARGE = 5000;
const MAX_TOTAL_BYTES_LARGE = 400_000_000;
/**
 * A repository larger than this (KB as GitHub stores it, compressed: the text is two or three times that) is not offered, as it would
 * not be read in reasonable time: the compendia (the great encyclopedias, gazetteers, anthologies and sūtra collections), about 70 texts.
 * Sizes are in `kanripo-sizes.json`, made by `scripts/kanripo-sizes.mjs` (the catalogue's own extent figures do not say: the
 * 御定淵鑑類函, 26 MB, is listed as “4 卷”).
 */
const MAX_STORED_KB = 5000;
/** @param {string} id */
const tooBigToImport = (id) =>
	/** @type {Record<string, number>} */ (SIZES[id] ?? 0) > MAX_STORED_KB;

const LICENCE = 'CC BY-SA 4.0 (stated by the Kanripo organisation on GitHub)';
const RIGHTS =
	'The Kanseki Repository states that its texts are licensed CC BY-SA 4.0: credit Kanripo (and the edition named), and share any adaptation on the same terms.';
/** the texts Kanripo took from CBETA (the Chinese Buddhist Electronic Text Association) carry CBETA's licence, which forbids commercial use */
const CBETA_LICENCE = 'CC BY-NC-SA 4.0 (CBETA’s licence for its texts: non-commercial use only)';
const CBETA_RIGHTS =
	'This text comes from CBETA (the Chinese Buddhist Electronic Text Association), whose copyright notice (https://cbeta.org/copyright) releases it under CC BY-NC-SA 4.0: no commercial use, not for sale; credit CBETA; the core content must stay unchanged when redistributed or reprocessed, and CBETA’s notice and version information must go with it. Kanripo’s own CC BY-SA 4.0 statement does not lift that. The Taishō and Xuzangjing printed editions are copyrighted by their publishers (Daizo Shuppan, Kokusho Kankokai), whom CBETA lists as licensors.';

/** how the catalogue says there is no known author (闕名 name missing, 佚名 name lost, 失譯 translator lost …): not a name for a persona */
const ANONYMOUS = /^(闕名|佚名|失名|失譯|無名氏|不詳|未詳|不著撰人)$/;

/**
 * The year ranges a catalogue's `DATES` gives, as personae keep them (personaYears.js). The catalogue writes `509 - 555`, `-507 - -400`,
 * `fl. 611`, `fl. 800 - 850`, `d. 1123`, `b. 1123`, `r. 1162 - 1189`, `15th cent`, `ca. 611 - ca. 650`, `1234?`, `?`. A year with `ca.` or
 * `?` has its last digit unknown; a century is its hundred years; one year alone is the range from it to itself.
 * @param {string} dates @returns {import('../../personaYears.js').YearRange[]}
 */
export function parseDates(dates) {
	const text = dates.trim();
	if (!text || text === '?') return [];
	const kind = /^fl\./.test(text) ? 'flourished' : /^r\./.test(text) ? 'reigned' : 'lived';
	const body = text.replace(/^(fl|r|d|b)\.\s*/, '');
	const only = /^(d|b)\./.exec(text)?.[1];
	/** a year, or the bounds of a century, from one end of a range @param {string} part @param {boolean} last */
	const year = (part, last) => {
		const p = part.trim();
		const cent = /^(\d{1,2})(?:st|nd|rd|th) cent/.exec(p);
		if (cent) return yearOf(last ? Number(cent[1]) * 100 : (Number(cent[1]) - 1) * 100 + 1);
		const m = /^(ca\.\s*)?(-?)(\d{1,4})(\?)?$/.exec(p);
		if (!m) return null;
		const n = yearOf(Number(m[2] + m[3]));
		return n && (m[1] || m[4]) ? n.slice(0, -1) + '?' : n;
	};
	const parts = body.split(/\s+-\s+/);
	const from = year(parts[0], false);
	const to = year(parts[parts.length - 1], true);
	if (only === 'd') return to ? [{ kind: 'lived', from: '????', to }] : [];
	if (only === 'b') return from ? [{ kind: 'lived', from, to: '????' }] : [];
	return from && to ? parseRanges([{ kind, from, to }]) : [];
}

/**
 * The years of an emperor the catalogue names by temple or posthumous name alone (元帝, 聖祖): his life and his reign, from
 * Wikidata (CC0), by his name and dynasty as the catalogue writes them (`scripts/kanripo-emperors.mjs` makes the table). Empty for anyone else.
 * @param {string} name @param {string} dynasty @returns {import('../../personaYears.js').YearRange[]}
 */
export function emperorYears(name, dynasty) {
	const e = /** @type {Record<string, { lived: string[], reigned: string[] }>} */ (EMPERORS)[
		`${name}|${dynasty}`
	];
	return e
		? parseRanges([
				{ kind: 'lived', from: e.lived[0], to: e.lived[1] },
				{ kind: 'reigned', from: e.reigned[0], to: e.reigned[1] }
			])
		: [];
}

/**
 * The Wikidata item of an emperor `emperorYears` knows (see there), or null.
 * @param {string} name @param {string} dynasty @returns {string | null}
 */
export function emperorQid(name, dynasty) {
	return /** @type {Record<string, { qid?: string }>} */ (EMPERORS)[`${name}|${dynasty}`]?.qid ?? null;
}

/** English for the divisions and categories, so a search for “medicine” or “chan” finds them */
export const ENGLISH = /** @type {Record<string, string>} */ ({
	KR1: 'Classics',
	KR1a: 'Changes (Yijing)',
	KR1b: 'Documents (Shujing)',
	KR1c: 'Odes (Shijing)',
	KR1d: 'Rites',
	KR1e: 'Spring and Autumn Annals',
	KR1f: 'Classic of Filial Piety',
	KR1g: 'General works on the Five Classics',
	KR1h: 'Four Books',
	KR1i: 'Music',
	KR1j: 'Philology (characters, glossaries, phonology)',
	KR2: 'History',
	KR2a: 'Standard histories',
	KR2b: 'Annals',
	KR2c: 'Topical histories',
	KR2d: 'Separate histories',
	KR2e: 'Miscellaneous histories',
	KR2f: 'Edicts and memorials',
	KR2g: 'Biographies',
	KR2h: 'Historical excerpts',
	KR2i: 'Records of regional states',
	KR2j: 'Seasonal observances (calendars)',
	KR2k: 'Geography',
	KR2l: 'Government offices',
	KR2m: 'Institutions and administration',
	KR2n: 'Bibliography and catalogues',
	KR2o: 'Historical criticism',
	KR3: 'Masters (philosophy and learning)',
	KR3a: 'Confucian',
	KR3b: 'Military',
	KR3c: 'Legalist',
	KR3d: 'Agriculture',
	KR3e: 'Medicine',
	KR3f: 'Astronomy and mathematics',
	KR3g: 'Divination and numerology',
	KR3h: 'Arts (painting, calligraphy, music)',
	KR3i: 'Catalogues and manuals (objects, plants)',
	KR3j: 'Miscellaneous schools',
	KR3k: 'Encyclopedias',
	KR3l: 'Fiction and anecdotes',
	KR4: 'Literature (collected works)',
	KR4a: 'Songs of Chu',
	KR4b: 'Individual collections: Han to Six Dynasties',
	KR4c: 'Individual collections: Tang',
	KR4d: 'Individual collections: Song',
	KR4e: 'Individual collections: Ming',
	KR4f: 'Individual collections: Qing',
	KR4g: 'Individual collections: modern',
	KR4h: 'Anthologies',
	KR4i: 'Criticism of poetry and prose',
	KR4j: 'Lyrics and drama (ci and qu)',
	KR5: 'Daoist canon',
	KR5a: 'Cavern of Perfection (Dongzhen)',
	KR5b: 'Cavern of Mystery (Dongxuan)',
	KR5c: 'Cavern of Spirit (Dongshen)',
	KR5d: 'Supplement: Great Mystery (Taixuan)',
	KR5e: 'Supplement: Great Peace (Taiping)',
	KR5f: 'Supplement: Great Purity (Taiqing)',
	KR5g: 'Supplement: Orthodox Unity (Zhengyi)',
	KR5h: 'Continuation of the Daoist canon',
	KR5i: 'Qing-dynasty Daoist writings',
	KR5j: 'Dunhuang Daoist manuscripts',
	KR6: 'Buddhist canon',
	KR6a: 'Āgama (early discourses)',
	KR6b: 'Jātaka and past-life stories',
	KR6c: 'Prajñāpāramitā (perfection of wisdom)',
	KR6d: 'Lotus Sūtra',
	KR6e: 'Avataṃsaka (Flower Garland)',
	KR6f: 'Ratnakūṭa (Jewel Heap)',
	KR6g: 'Nirvāṇa Sūtra',
	KR6h: 'Mahāsaṃnipāta (Great Assembly)',
	KR6i: 'Miscellaneous sūtras',
	KR6j: 'Esoteric (tantric) texts',
	KR6k: 'Vinaya (monastic discipline)',
	KR6l: 'Abhidharma',
	KR6m: 'Madhyamaka (Middle Way)',
	KR6n: 'Yogācāra',
	KR6o: 'Treatise collections',
	KR6p: 'Pure Land',
	KR6q: 'Chan (Zen)',
	KR6r: 'Histories and biographies',
	KR6s: 'Encyclopedic compilations',
	KR6t: 'Continued schools (Japan)',
	KR6u: 'Dunhuang manuscripts',
	KR6v: 'New compilations'
});

/** the dynasties most often named, in English, for the search */
const DYNASTIES = /** @type {Record<string, string>} */ ({
	周: 'Zhou',
	秦: 'Qin',
	漢: 'Han',
	晉: 'Jin',
	唐: 'Tang',
	宋: 'Song',
	遼: 'Liao',
	金: 'Jin',
	元: 'Yuan',
	明: 'Ming',
	清: 'Qing',
	隋: 'Sui',
	魏: 'Wei',
	梁: 'Liang',
	陳: 'Chen',
	齊: 'Qi',
	吳: 'Wu',
	蜀: 'Shu',
	五代: 'Five Dynasties',
	南朝: 'Southern Dynasties',
	北朝: 'Northern Dynasties',
	民國: 'Republic'
});
/** @param {string} dynasty "唐前半", "南朝宋": English for the names it holds */
const dynastyEnglish = (dynasty) =>
	Object.entries(DYNASTIES)
		.filter(([zh]) => dynasty.includes(zh))
		.map(([, en]) => en)
		.join(' ');

/**
 * @typedef {{ id: string, title: string, dynasty: string, author: string, people: string[], extent: string, cbeta: string, edition: string, authors: { name: string, dynasty: string, years: import('../../personaYears.js').YearRange[] }[],
 *   category: string, categoryName: string, division: string, divisionName: string, order: number, haystack: string }} Entry
 */

/** @type {{ at: number, entries: Entry[], byId: Map<string, Entry> } | null} */
let catalog = null;
/** @type {Promise<unknown> | null} */
let loading = null;

/** lower case, with the full-width forms made plain @param {string} s */
const plain = (s) => s.normalize('NFKC').toLowerCase();

/** @param {string} path */
const catalogFile = (path) =>
	fetchSource(`${CATALOG_RAW}${path}`, {
		as: 'text',
		timeoutMs: 60000,
		maxBytes: 4_000_000,
		label: 'GitHub'
	});

/**
 * The texts of one category file (an org outline: `*** KR5c0057 老子--` then a property drawer and `***** <person>` entries).
 * @param {string} body @param {{ id: string, name: string }} category @param {{ id: string, name: string }} division
 * @returns {Omit<Entry, 'order' | 'haystack'>[]}
 */
export function parseCategory(body, category, division) {
	/** @type {Omit<Entry, 'order' | 'haystack'>[]} */
	const out = [];
	/** @type {Omit<Entry, 'order' | 'haystack'> | null} */
	let cur = null;
	/** @type {{ name: string, function: string, dynasty: string, dates: string, person: boolean } | null} */
	let person = null;
	/** @type {{ name: string, function: string, dynasty: string, dates: string, person: boolean }[]} */
	let people = [];
	const close = () => {
		if (!cur) return;
		// those who wrote it (撰 著 作) are its authors; failing that, whoever is named
		const wrote = people.filter((p) => /[撰著作]/.test(p.function)).map((p) => p.name);
		const chosen = wrote.length ? people.filter((p) => /[撰著作]/.test(p.function)) : people;
		cur.authors = chosen.length
			? chosen.map((p) => ({
					name: p.name,
					dynasty: p.dynasty,
					years: emperorYears(p.name, p.dynasty || cur.dynasty).length
						? emperorYears(p.name, p.dynasty || cur.dynasty)
						: parseDates(p.dates)
				}))
			: cur.author && !ANONYMOUS.test(cur.author)
				? [{ name: cur.author, dynasty: cur.dynasty, years: emperorYears(cur.author, cur.dynasty) }]
				: [];
		// the same name with the same years is one author
		cur.authors = cur.authors.filter(
			(a, i, all) =>
				all.findIndex(
					(b) => b.name === a.name && formatRanges(b.years) === formatRanges(a.years)
				) === i
		);
		cur.people = [...new Set(cur.authors.map((a) => a.name))];
		out.push(cur);
	};
	for (const line of body.split('\n')) {
		const t = /^\*\*\* (KR\d[a-z]\d{4}) (.*)$/.exec(line);
		if (t) {
			close();
			// "title-dynasty-author"; a part may be missing
			const [title, dynasty = '', ...rest] = t[2].trim().split('-');
			cur = {
				id: t[1],
				title: title.trim(),
				dynasty: dynasty.trim(),
				author: rest.join('-').trim(),
				people: [],
				authors: [],
				extent: '',
				cbeta: '',
				edition: '',
				category: category.id,
				categoryName: category.name,
				division: division.id,
				divisionName: division.name
			};
			person = null;
			people = [];
			continue;
		}
		if (!cur) continue;
		const p = /^\*{5} (.+)$/.exec(line);
		if (
			p &&
			!/^(人物|版本)$/.test(p[1].trim()) &&
			!ANONYMOUS.test(p[1].trim()) &&
			!/^[\x20-\x7e]+$/.test(p[1].trim())
		) {
			// (a name in Latin letters only is a witness's code: WYG, orig …)
			// the witnesses (editions) are listed at this level too (SJB, WYG, DZJY …): a person is one whose drawer gives a function or dynasty
			person = { name: p[1].trim(), function: '', dynasty: '', dates: '', person: false };
			continue;
		}
		const m = /^\s*:([A-Z_]+):\s*(.*)$/.exec(line);
		if (!m) continue;
		if (m[1] === 'EXTENT') {
			cur.extent = m[2].trim();
		} else if (m[1] === 'CBETA_ID') cur.cbeta = m[2].trim();
		else if (m[1] === 'BASEEDITION') cur.edition = m[2].trim();
		else if (person && (m[1] === 'FUNCTION' || m[1] === 'DYNASTY' || m[1] === 'DATES')) {
			if (m[1] === 'FUNCTION') person.function = m[2].trim();
			if (m[1] === 'DYNASTY') person.dynasty = m[2].trim();
			if (m[1] === 'DATES') person.dates = m[2].trim();
			if (!person.person) {
				person.person = true;
				people.push(person);
			}
		}
	}
	close();
	return out;
}

/** Every text in the catalogue. */
async function load() {
	const readme = await catalogFile('README.org');
	/** @type {{ id: string, name: string, categories: { id: string, name: string }[] }[]} */
	const divisions = [];
	for (const line of readme.split('\n')) {
		let m = /^\*\* (KR\d) (.+)$/.exec(line);
		if (m) divisions.push({ id: m[1], name: m[2].trim(), categories: [] });
		m = /^\*\*\* \[\[file:KR\/(KR\d[a-z]+)\.txt\]\[KR\d[a-z]+ (.+)\]\]/.exec(line);
		if (m && divisions.length)
			divisions[divisions.length - 1].categories.push({ id: m[1], name: m[2].trim() });
	}
	const jobs = divisions.flatMap((d) => d.categories.map((c) => ({ d, c })));
	if (!jobs.length) throw new SourceError(502, `${NAME} sent a catalogue that was not understood.`);
	/** @type {Entry[]} */
	const entries = [];
	for (let i = 0; i < jobs.length; i += 6) {
		const bodies = await Promise.all(
			jobs.slice(i, i + 6).map(({ c }) => catalogFile(`KR/${c.id}.txt`))
		);
		bodies.forEach((body, k) => {
			const { d, c } = jobs[i + k];
			for (const e of parseCategory(body, c, d)) {
				const haystack = plain(
					[
						e.id,
						e.title,
						e.dynasty,
						dynastyEnglish(e.dynasty),
						e.author,
						e.people.join(' '),
						e.categoryName,
						ENGLISH[e.category] ?? '',
						e.divisionName,
						ENGLISH[e.division] ?? ''
					].join(' ')
				);
				entries.push({ ...e, order: entries.length, haystack });
			}
		});
	}
	if (!entries.length) throw new SourceError(502, `${NAME} sent a catalogue with no texts in it.`);
	return { entries, byId: new Map(entries.map((e) => [e.id, e])) };
}

/** The catalogue, loaded once and kept for 12 hours. */
async function index() {
	if (catalog && Date.now() - catalog.at < CATALOG_TTL_MS) return catalog;
	loading ??= (async () => {
		try {
			catalog = { at: Date.now(), ...(await load()) };
		} catch (err) {
			if (!catalog) throw err; // an old list is better than none
		} finally {
			loading = null;
		}
	})();
	await loading;
	return /** @type {NonNullable<typeof catalog>} */ (catalog);
}

/** a word of Latin letters has to be a whole word (“chan” is not “Changes”); Chinese is found anywhere @param {string} haystack @param {string} w */
const inHaystack = (haystack, w) =>
	/^[a-z0-9]+$/.test(w)
		? new RegExp(`(^|[^a-z0-9])${w}($|[^a-z0-9])`).test(haystack)
		: haystack.includes(w);

/** The catalogue's entry for a text (for scripts that make a list of them), or null. @param {string} id */
export async function entryFor(id) {
	return (await index()).byId.get(id) ?? null;
}

/** @param {Entry} e */
const repoUrl = (e) => `https://github.com/kanripo/${e.id}`;

/**
 * @param {string} q words from a title, author, dynasty or category (in Chinese or English: “老子”, “Tang”, “medicine”), or a text id (`KR5c0057`)
 */
export async function search(q) {
	const words = plain(q).split(/\s+/).filter(Boolean);
	const id = q.trim().toLowerCase();
	const idPrefix = /^kr\d[a-z]?\d{0,4}$/.test(id); // `KR6`, `KR5c`: the texts of a division or category
	const found = (await index()).entries
		.filter(
			(e) =>
				e.id.toLowerCase() === id ||
				(idPrefix && e.id.toLowerCase().startsWith(id)) ||
				words.every((w) => inHaystack(e.haystack, w))
		)
		.map((e) => {
			const t = plain(e.title);
			// the id asked for, then titles that are the words, begin with them, hold them, then the rest in catalogue order
			const order =
				e.id.toLowerCase() === id
					? 0
					: t === words.join('')
						? 1
						: t.startsWith(words[0] ?? '')
							? 2
							: t.includes(words[0] ?? '')
								? 3
								: 4;
			return { e, order };
		})
		.sort((a, b) => a.order - b.order || a.e.order - b.e.order)
		.slice(0, SEARCH_LIMIT);
	const headwords = headwordsFor(q).map((h) => ({
		id: passageId(h),
		title: `御定佩文韻府 · ${h.char}`,
		author: null,
		detail: `${PEIWEN} · ${h.tone} ${h.rhyme} · ${h.volume} · about ${h.size.toLocaleString('en-US')} characters · the passage for the headword ${h.char} (phrases ending in it)`,
		url: `https://github.com/kanripo/${PEIWEN}`
	}));
	const passages = compendia.passagesFor(q, 30).map((p) => ({
		id: compendia.passageId(p),
		title: `${p.bookTitle} · ${p.part ? `${p.part} · ` : ''}${p.heading}`,
		author: null,
		detail: `${p.book} · page ${p.page} · about ${p.size.toLocaleString('en-US')} characters · a passage of the book, not the whole`,
		url: `https://github.com/kanripo/${p.book}`
	}));
	return headwords.concat(
		passages,
		found.map(({ e }) => {
			const tooBig = tooBigToImport(e.id);
			return {
				id: e.id,
				title: e.title,
				author: e.people.length ? e.people.join('; ') : null,
				detail: [
					e.id,
					e.dynasty,
					`${e.categoryName} ${ENGLISH[e.category] ?? ''}`.trim(),
					/\d/.test(e.extent) ? e.extent : '',
					e.cbeta ? 'CBETA: non-commercial use only' : '',
					tooBig ? 'too large to import' : ''
				]
					.filter(Boolean)
					.join(' · '),
				url: repoUrl(e),
				...(tooBig ? { tooBig: true } : {})
			};
		})
	);
}

/** @param {string} s a line of a chapter file, without its markup */
const clean = (s) =>
	s
		.replace(/<pb:[^>]*>/g, '')
		.replace(/<md:[^>]*>/g, '')
		.replace(/¶/g, '')
		.replace(/&KR\d+;/g, '〓') // a character with no code point, kept apart in Kanripo's own table
		.replace(/\s+$/, '');

/**
 * One chapter file as Markdown blocks. Lines are physical lines of the source edition, so they are joined (Chinese takes no spaces)
 * into paragraphs, which a blank line, a heading, a verse block, or (in the plain editions with none) an indented line ends.
 * @param {string} raw
 * @returns {{ level: number, text: string }[]} a heading has level 1 or more (its `*` count); a paragraph has level 0
 */
export function convertFile(raw) {
	/** @type {{ level: number, text: string }[]} */
	const out = [];
	/** @type {string[]} */
	let lines = [];
	let verse = false;
	let prevIndented = false;
	const flush = () => {
		if (!lines.length) return;
		if (verse) {
			out.push({ level: 0, text: lines.join(' / ') });
		} else {
			// a run with no break at all (the plain editions) is cut at a sentence end, or failing that after about 1,500 characters
			let chunk = '';
			for (const l of lines) {
				chunk += l;
				if ((chunk.length >= 600 && /[。！？」』]$/.test(l)) || chunk.length >= 1500) {
					out.push({ level: 0, text: chunk });
					chunk = '';
				}
			}
			if (chunk) out.push({ level: 0, text: chunk });
		}
		lines = [];
	};
	for (const line of raw.split('\n')) {
		const t = line.trim();
		if (/^#\+BEGIN_VERSE/i.test(t)) {
			flush();
			verse = true;
			continue;
		}
		if (/^#\+END_VERSE/i.test(t)) {
			flush();
			verse = false;
			continue;
		}
		if (t.startsWith('#')) continue; // properties and comments
		const h = /^(\*+) +(.*)$/.exec(t);
		if (h) {
			flush();
			const text = clean(h[2]).trim();
			if (text) out.push({ level: h[1].length, text });
			continue;
		}
		if (t === '' || t === '¶') {
			flush();
			prevIndented = false;
			continue;
		}
		const text = clean(line);
		if (!text.trim()) continue; // a page mark alone
		const indented = /^[\s\u3000]/.test(text);
		if (!verse && indented && !prevIndented) flush(); // the plain editions set commentary apart by indenting it
		prevIndented = indented;
		lines.push(text.trim());
	}
	flush();
	return out;
}

/**
 * The chapter files a repository's Readme.org points to, in order (a file once, with the first label it has).
 * Those in sub-folders (alternative arrangements) are left out.
 * @param {string} readme @returns {{ file: string, label: string }[]}
 */
export function chapterFiles(readme) {
	/** @type {{ file: string, label: string }[]} */
	const files = [];
	const seen = new Set();
	for (const m of readme.matchAll(/\[\[file:([^\]:/]+\.txt)(?:::[^\]]*)?\](?:\[([^\]]*)\])?\]/g)) {
		if (seen.has(m[1])) continue;
		seen.add(m[1]);
		files.push({ file: m[1], label: (m[2] ?? '').trim() });
	}
	return files;
}

/**
 * Every file's blocks as Markdown. The `*` counts in the files are renumbered 1, 2, 3 by those used; a file with no heading of its
 * own (and the text has several files) is given its Readme label as one, as deep as the shallowest the text has.
 * @param {{ blocks: { level: number, text: string }[], label: string }[]} parts
 */
export function toMarkdown(parts) {
	const own = [
		...new Set(parts.flatMap((p) => p.blocks.filter((b) => b.level).map((b) => b.level)))
	].sort((a, b) => a - b);
	const fileLevel = own[0] ?? 1;
	const used = [...new Set([...own, ...(parts.length > 1 ? [fileLevel] : [])])].sort(
		(a, b) => a - b
	);
	/** @type {string[]} */
	const out = [];
	for (const { blocks, label } of parts) {
		if (parts.length > 1 && label && !blocks.some((b) => b.level))
			out.push(`${'#'.repeat(used.indexOf(fileLevel) + 1)} ${label}`);
		for (const b of blocks)
			out.push(b.level ? `${'#'.repeat(used.indexOf(b.level) + 1)} ${b.text}` : b.text);
	}
	return out.join('\n\n');
}

/** @param {string} id a Kanripo text id, like `KR5c0057` @param {{ allowLarge?: boolean }} [options] allowLarge: the compendia too (for a deposit run on the server, not a user's import) */
export async function text(id, { allowLarge = false } = {}) {
	if (id.startsWith(`${PEIWEN}:`)) return passage(id);
	if (compendia.isPassageId(id)) return compendiaPassage(id);
	if (!/^KR[1-6][a-z]\d{4}$/.test(id)) throw new SourceError(400, `That is not a ${NAME} text.`);
	const entry = (await index()).byId.get(id);
	if (!entry) throw new SourceError(404, `${NAME} has no such text.`);
	if (!allowLarge && tooBigToImport(id))
		throw new SourceError(413, 'That text is too large to import.');
	/** @param {string} file */
	const raw = (file) =>
		fetchSource(`${TEXT_RAW}${id}/master/${encodeURIComponent(file)}`, {
			as: 'text',
			timeoutMs: 60000,
			maxBytes: 4_000_000,
			label: 'GitHub'
		});
	let readme;
	try {
		readme = await raw('Readme.org');
	} catch (err) {
		if (err instanceof SourceError && err.status === 404)
			throw new SourceError(
				404,
				`${NAME} lists this text, but its repository has not been published.`
			);
		throw err;
	}
	const files = chapterFiles(readme);
	if (!files.length)
		throw new SourceError(404, `${NAME}'s repository for this text lists no chapters.`);
	if (files.length > (allowLarge ? MAX_FILES_LARGE : MAX_FILES))
		throw new SourceError(413, 'That text is too large to import.');

	/** @type {{ blocks: { level: number, text: string }[], label: string }[]} */
	const parts = [];
	let bytes = 0;
	let edition = '';
	/** @type {string[]} */
	const missing = [];
	for (let i = 0; i < files.length; i += 4) {
		const group = files.slice(i, i + 4);
		// a chapter the Readme lists but the repository lacks (玉海's last two) is left out, and said so
		const bodies = await Promise.all(
			group.map((f) =>
				raw(f.file).catch((err) => {
					if (err instanceof SourceError && err.status === 404) return null;
					throw err;
				})
			)
		);
		bodies.forEach((body, k) => {
			if (body === null) return void missing.push(group[k].file.replace(/\.txt$/, ''));
			bytes += body.length;
			edition ||= /^#\+PROPERTY:\s*BASEEDITION\s+(\S+)/m.exec(body)?.[1] ?? '';
			parts.push({ blocks: convertFile(body), label: group[k].label });
		});
		if (bytes > (allowLarge ? MAX_TOTAL_BYTES_LARGE : MAX_TOTAL_BYTES))
			throw new SourceError(413, 'That text is too large to import.');
	}
	if (!parts.length)
		throw new SourceError(
			404,
			`${NAME}'s repository for this text has none of the chapters it lists.`
		);
	const body = toMarkdown(parts);
	const en = ENGLISH[entry.category] ?? '';
	return {
		title: entry.title,
		notes: [
			`Read whole from the Kanripo repository ${id} on GitHub (${files.length} file${files.length === 1 ? '' : 's'}${edition || entry.edition ? `, edition ${edition || entry.edition}` : ''}). The page marks and the editors' comments were left out.${missing.length ? ` Not in the repository, so not here: ${missing.join(', ')}.` : ''}`
		],
		body,
		details: {
			source: NAME,
			sourceUrl: repoUrl(entry),
			title: entry.title,
			author: entry.authors.map((a) => a.name).join(';'),
			authorYears: entry.authors.map((a) => formatRanges(a.years)).join(';'),
			citation: [
				entry.dynasty,
				`${entry.categoryName}${en ? `, ${en}` : ''}`,
				edition || entry.edition ? `edition ${edition || entry.edition}` : ''
			]
				.filter(Boolean)
				.join(', '),
			identifier: id,
			...(entry.cbeta
				? { publisher: 'CBETA', license: CBETA_LICENCE, rights: CBETA_RIGHTS }
				: { license: LICENCE, rights: RIGHTS }),
			language: 'Chinese'
		}
	};
}

/**
 * One headword's block of 御定佩文韻府 (a book too large to store whole), fetched from its chapter file. The marks the book sets inside
 * its quotations to break lines (`/`) are dropped; 丨 stands for the headword or phrase, as in the book.
 * @param {string} id `KR3k0059:東`
 */
async function passage(id) {
	const h = passageOf(id);
	if (!h) throw new SourceError(404, `${NAME} has no such headword in the 御定佩文韻府.`);
	const entry = (await index()).byId.get(PEIWEN);
	if (!entry) throw new SourceError(404, `${NAME} has no such text.`);
	const file = fileOf(h);
	const rawFile = await fetchSource(`${TEXT_RAW}${PEIWEN}/master/${file}`, {
		as: 'text',
		timeoutMs: 60000,
		maxBytes: 4_000_000,
		label: 'GitHub'
	});
	const block = blockOf(rawFile, h);
	if (!block) throw new SourceError(404, 'GitHub has no such passage.');
	const body = toMarkdown([
		{
			blocks: [
				{ level: 1, text: `${h.char}` },
				...convertFile(block.replace(/\//g, '')).map((b) => ({
					...b,
					level: b.level ? b.level + 1 : 0
				}))
			],
			label: ''
		}
	]);
	return {
		title: `御定佩文韻府 · ${h.char}`,
		notes: [
			`Read from the Kanripo repository ${PEIWEN} on GitHub (${file}, page ${h.page}): the headword ${h.char}, ${h.tone} ${h.rhyme}, ${h.volume}, with the phrases the book files under it. The rest of the book was not fetched.`
		],
		body,
		details: {
			source: NAME,
			sourceUrl: repoUrl(entry),
			title: `御定佩文韻府 · ${h.char}`,
			author: entry.authors.map((a) => a.name).join(';'),
			authorYears: entry.authors.map((a) => formatRanges(a.years)).join(';'),
			citation: [
				entry.dynasty,
				`${h.tone} ${h.rhyme}`,
				h.volume,
				`edition ${entry.edition || 'WYG'}`
			]
				.filter(Boolean)
				.join(', '),
			identifier: id,
			license: LICENCE,
			rights: RIGHTS,
			language: 'Chinese'
		}
	};
}

/**
 * One topic's passage of a compendium too large to store whole (compendia.js), fetched from its chapter file.
 * @param {string} id `KR3k0012:101:10`
 */
async function compendiaPassage(id) {
	const p = compendia.passageOf(id);
	if (!p) throw new SourceError(404, `${NAME} has no such passage.`);
	const entry = (await index()).byId.get(p.book);
	if (!entry) throw new SourceError(404, `${NAME} has no such text.`);
	const file = compendia.fileOf(p);
	const rawFile = await fetchSource(`${TEXT_RAW}${p.book}/master/${file}`, {
		as: 'text',
		timeoutMs: 60000,
		maxBytes: 4_000_000,
		label: 'GitHub'
	});
	const block = compendia.blockOf(rawFile, p);
	if (!block) throw new SourceError(404, 'GitHub has no such passage.');
	const title = `${p.bookTitle} · ${p.part ? `${p.part} · ` : ''}${p.heading}`;
	const body = toMarkdown([
		{
			blocks: [
				{ level: 1, text: p.heading },
				...convertFile(block.replace(/^[^\n]*\n?/, '')).map((b) => ({
					...b,
					level: b.level ? b.level + 1 : 0
				}))
			],
			label: ''
		}
	]);
	return {
		title,
		notes: [
			`Read from the Kanripo repository ${p.book} on GitHub (${file}, page ${p.page}): the passage ${p.part ? `${p.part}, ` : ''}${p.heading}. The rest of the book was not fetched.`
		],
		body,
		details: {
			source: NAME,
			sourceUrl: repoUrl(entry),
			title,
			author: entry.authors.map((a) => a.name).join(';'),
			authorYears: entry.authors.map((a) => formatRanges(a.years)).join(';'),
			citation: [entry.dynasty, p.part, `edition ${entry.edition || 'WYG'}`]
				.filter(Boolean)
				.join(', '),
			identifier: id,
			license: LICENCE,
			rights: RIGHTS,
			language: 'Chinese'
		}
	};
}

/**
 * The distinct authors of the whole catalogue, as an import's details would name them (for pre-importing their personae).
 * `qid` is given for an emperor the table in `kanripo-emperors.json` settles.
 * @returns {Promise<{ author: string, authorYears: string, language: string, qid?: string }[]>}
 */
export async function catalogAuthors() {
	/** @type {Map<string, { author: string, authorYears: string, language: string, qid?: string }>} */
	const out = new Map();
	for (const e of (await index()).entries) {
		for (const a of e.authors) {
			const authorYears = formatRanges(a.years);
			const key = `${a.name}|${authorYears}`;
			if (out.has(key)) continue;
			const qid = emperorQid(a.name, a.dynasty || e.dynasty);
			out.set(key, { author: a.name, authorYears, language: 'Chinese', ...(qid ? { qid } : {}) });
		}
	}
	return [...out.values()];
}
