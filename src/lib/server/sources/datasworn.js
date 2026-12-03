import { SourceError, fetchSource } from './http.js';

/**
 * Ironsworn, Ironsworn: Delve, Ironsworn: Starforged and Sundered Isles, by Shawn Tomkin, as Datasworn publishes them:
 * the books' text as JSON (github.com/rsek/datasworn), fetched from the npm packages on the jsDelivr CDN.
 *
 * Each book is cut into the collections it is made of (an atlas, a set of oracles, a category of moves, a set of
 * truths...), each imported as one text. Every part says its own licence, and they differ: Ironsworn's rules and oracles
 * are CC BY 4.0, but its setting (the Ironlands atlas, its truths and its folk) is CC BY-NC-SA 4.0, as is most of
 * Sundered Isles. The licence imported with a text is the one its own part gives.
 */

const NAME = 'Ironsworn (Datasworn)';
const VERSION = '0.1.0-0';
const BOOKS = [
	{ pkg: 'ironsworn-classic', file: 'json/classic.json' },
	{ pkg: 'ironsworn-classic-delve', file: 'json/delve.json' },
	{ pkg: 'starforged', file: 'json/starforged.json' },
	{ pkg: 'sundered-isles', file: 'json/sundered_isles.json' }
];
/** the parts of a book made of collections: each collection is a text */
const COLLECTED = { atlas: 'Atlas', npcs: 'Folk', oracles: 'Oracles', moves: 'Moves', assets: 'Assets' };
/** the parts made of single entries: the whole part is a text */
const WHOLE = { truths: 'Truths', delve_sites: 'Delve sites', site_themes: 'Site themes', site_domains: 'Site domains', rarities: 'Rarities' };
const BOOK_TTL_MS = 12 * 60 * 60 * 1000;
const ID = /^([a-z-]+):([a-z_]+):([a-z0-9_]+|\*)$/;

/** @type {Map<string, { at: number, book: any }>} */
const cache = new Map();

/** @param {string} pkg */
async function book(pkg) {
	const b = BOOKS.find((x) => x.pkg === pkg);
	if (!b) throw new SourceError(404, `${NAME} has no such book.`);
	const had = cache.get(pkg);
	if (had && Date.now() - had.at < BOOK_TTL_MS) return had.book;
	const data = await fetchSource(`https://cdn.jsdelivr.net/npm/@datasworn/${pkg}@${VERSION}/${b.file}`, { maxBytes: 6_000_000, timeoutMs: 40000, label: NAME });
	if (!data?.title) throw new SourceError(502, `${NAME} sent something that was not understood.`);
	cache.set(pkg, { at: Date.now(), book: data });
	return data;
}

/** @typedef {{ id: string, title: string, part: string, node: any, license: string }} Piece */

/** The first licence given in a part of a book. @param {any} node @returns {string} */
function licenseIn(node) {
	if (!node || typeof node !== 'object') return '';
	if (typeof node._source?.license === 'string') return node._source.license;
	for (const v of Object.values(node)) {
		const l = typeof v === 'object' ? licenseIn(v) : '';
		if (l) return l;
	}
	return '';
}

/** Every importable piece of a book. @param {string} pkg @param {any} b @returns {Piece[]} */
function piecesOf(pkg, b) {
	/** @type {Piece[]} */
	const out = [];
	for (const [part, label] of Object.entries(COLLECTED)) {
		for (const [key, node] of Object.entries(b[part] ?? {})) {
			out.push({ id: `${pkg}:${part}:${key}`, title: `${b.title}: ${node.name ?? key}`, part: label, node, license: licenseIn(node) || b.license });
		}
	}
	for (const [part, label] of Object.entries(WHOLE)) {
		const entries = b[part] ?? {};
		if (!Object.keys(entries).length) continue;
		out.push({ id: `${pkg}:${part}:*`, title: `${b.title}: ${label}`, part: label, node: { contents: entries }, license: licenseIn(entries) || b.license });
	}
	return out;
}

/** a licence address as its short name @param {string} url */
const licenseName = (url) => {
	const m = /licenses\/([a-z-]+)\/(\d\.\d)/.exec(url);
	return m ? `CC ${m[1].toUpperCase()} ${m[2]}` : url;
};

/** @param {string} q */
export async function search(q) {
	const words = q.toLowerCase().split(/\s+/).filter((w) => w && !['ironsworn', 'datasworn'].includes(w));
	const books = await Promise.all(BOOKS.map(async (b) => [b.pkg, await book(b.pkg)]));
	return books
		.flatMap(([pkg, b]) => piecesOf(pkg, b))
		.filter((p) => words.every((w) => `${p.title} ${p.part}`.toLowerCase().includes(w)))
		.slice(0, 80)
		.map((p) => ({ id: p.id, title: p.title, author: 'Shawn Tomkin', detail: `${p.part} · ${licenseName(p.license)}`, url: 'https://ironswornrpg.com' }));
}

/** Datasworn's own links and template marks, as plain words. @param {unknown} s */
const plain = (s) =>
	String(s ?? '')
		.replace(/\[([^\]]+)\]\(datasworn:[^)]*\)/g, '$1')
		.replace(/\{\{[^}]*\}\}/g, '')
		.trim();

/** a roll range, "1-2" or "7" @param {any} roll */
const range = (roll) => (roll && Number.isFinite(roll.min) ? (roll.min === roll.max ? `${roll.min}` : `${roll.min}–${roll.max}`) : '');

const LABELLED = /** @type {const} */ ([
	['quest_starter', 'Quest starter'],
	['your_truth', 'Your truth'],
	['your_character', 'Your character'],
	['nature', 'Nature'],
	['requirement', 'Requirement']
]);
const LISTS = /** @type {const} */ ([
	['features', 'Features'],
	['drives', 'Drives'],
	['tactics', 'Tactics'],
	['dangers', 'Dangers'],
	['denizens', 'Denizens'],
	['abilities', 'Abilities'],
	['rows', 'Table'],
	['options', 'Options']
]);

/** One item of a list as a line. @param {any} item */
function line(item) {
	if (typeof item === 'string') return `- ${plain(item)}`;
	const roll = range(item?.roll);
	const words = [item?.text, item?.text2, item?.text3].map(plain).filter(Boolean).join(' · ') || plain(item?.summary) || plain(item?.name) || plain(item?.description);
	return words ? `- ${roll ? `${roll}: ` : ''}${words}` : '';
}

/**
 * A node of a book as Markdown: its words, its lists and its own entries under headings one level down.
 * @param {any} node @param {number} level the heading level of its entries
 * @returns {string[]} paragraphs
 */
function render(node, level) {
	/** @type {string[]} */
	const out = [];
	// a summary is a shorter telling of the description, and a move's text already says its trigger
	for (const key of node.description ? ['description', 'text'] : ['summary', 'text']) if (typeof node[key] === 'string' && plain(node[key])) out.push(plain(node[key]));
	if (node.trigger?.text && !node.text) out.push(`**Trigger:** ${plain(node.trigger.text)}`);
	for (const [key, label] of LABELLED) if (typeof node[key] === 'string' && plain(node[key])) out.push(`**${label}:** ${plain(node[key])}`);
	if (Number.isFinite(node.rank)) out.push(`**Rank:** ${node.rank}`);
	if (node.outcomes) for (const [k, label] of [['strong_hit', 'Strong hit'], ['weak_hit', 'Weak hit'], ['miss', 'Miss']]) if (node.outcomes[k]?.text) out.push(`**${label}:** ${plain(node.outcomes[k].text)}`);
	for (const [key, label] of LISTS) {
		const list = node[key];
		if (!Array.isArray(list) || !list.length) continue;
		// options with words of their own (a truth's) are entries; others are lines
		if (key === 'options' && list.some((o) => o?.description)) {
			list.forEach((o, i) => out.push(`${'#'.repeat(level)} ${range(o.roll) || `Option ${i + 1}`}${o.summary ? `: ${plain(o.summary)}` : ''}`, ...render({ ...o, summary: undefined }, level + 1)));
			continue;
		}
		const lines = list.map(line).filter(Boolean);
		if (lines.length) out.push(`**${label}**`, lines.join('\n'));
	}
	for (const key of ['contents', 'collections', 'variants']) {
		for (const child of Object.values(node[key] ?? {})) {
			if (!child || typeof child !== 'object') continue;
			out.push(`${'#'.repeat(Math.min(level, 6))} ${plain(child.name) || 'Untitled'}`, ...render(child, level + 1));
		}
	}
	return out;
}

/** @param {string} id `<book>:<part>:<collection>`, or `<book>:<part>:*` for a whole part */
export async function text(id) {
	const m = ID.exec(id);
	if (!m) throw new SourceError(400, `That is not a ${NAME} text.`);
	const [, pkg, part] = m;
	const b = await book(pkg);
	const piece = piecesOf(pkg, b).find((p) => p.id === id);
	if (!piece) throw new SourceError(404, `${NAME} has no such text (${part}).`);
	const authors = (b.authors ?? []).map((/** @type {any} */ a) => a.name).filter(Boolean).join('; ');
	return {
		title: piece.title,
		notes: ['Game terms that link to other parts of the book are kept as plain words.'],
		body: render(piece.node, 1).join('\n\n'),
		details: {
			source: NAME,
			sourceUrl: b.url || 'https://ironswornrpg.com',
			title: piece.title,
			author: authors || 'Shawn Tomkin',
			published: String(b.date ?? ''),
			license: piece.license,
			rights: `${licenseName(piece.license)} (${piece.license}): reuse must credit the author${/-sa\//.test(piece.license + '/') ? ' and share alike' : ''}${/-nc-/.test(piece.license) ? ', and not for commercial purposes' : ''}. Text from Datasworn (github.com/rsek/datasworn), @datasworn/${pkg}@${VERSION}.`,
			language: 'English',
			identifier: id
		}
	};
}
