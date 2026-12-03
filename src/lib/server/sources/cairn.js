import { SourceError, fetchSource } from './http.js';

/**
 * Cairn, an open tabletop role-playing game by Yochai Gal: its rules, Warden's Guide, adventures and monsters, from the
 * Markdown its website is built from (github.com/yochaigal/cairn). The site says its text is licensed CC BY-SA 4.0.
 *
 * Only pages that are the game's own are offered. Adventure conversions and some hacks are other people's work
 * "reproduced with permission", which is not a licence to pass on, and the "originals" are links to other stores: those
 * are left out, and a hack is offered only when it says it is CC BY-SA itself.
 */

const NAME = 'Cairn';
const REPO = 'yochaigal/cairn';
const RAW = `https://raw.githubusercontent.com/${REPO}/main/`;
const SITE = 'https://cairnrpg.com/';
const LICENSE = 'CC BY-SA 4.0';
const TREE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_RESULTS = 60;

/** the folders offered, in the order they are listed, and what each holds */
const SHELVES = [
	{ path: /^adventures\/first-party\/cas-[^/]+\.md$/, label: 'Adventure (Cairn Adventure Series)' },
	{ path: /^second-edition\/wardens-guide\/[^/]+\.md$/, label: "Warden's Guide (second edition)" },
	{ path: /^second-edition\/players-guide\/[^/]+\.md$/, label: "Player's Guide (second edition)" },
	{ path: /^second-edition\/backgrounds\/[^/]+\.md$/, label: 'Background (second edition)' },
	{ path: /^first-edition\/(cairn-srd|example-of-play)\.md$/, label: 'First edition' },
	{ path: /^barebones\/rules\/[^/]+\.md$/, label: 'Barebones edition' },
	{ path: /^resources\/(?!useful-links|logos|monsters-other-formats|pregens|rules-summary|hirelings-mounts)[^/]+\.md$/, label: 'Resource' },
	{ path: /^resources\/monsters\/[^/]+\.md$/, label: 'Monster' },
	{ path: /^hacks\/[^/]+\.md$/, label: 'Hack', ownLicence: true }
];

/** too small to be more than a link elsewhere */
const MIN_BYTES = 300;

/** @type {{ at: number, files: { path: string, size: number }[] } | null} */
let tree = null;

/** The repository's Markdown files on the offered shelves (fetched once every few hours). */
async function files() {
	if (tree && Date.now() - tree.at < TREE_TTL_MS) return tree.files;
	const data = await fetchSource(`https://api.github.com/repos/${REPO}/git/trees/main?recursive=1`, { label: NAME });
	const all = /** @type {{ path: string, type: string, size?: number }[]} */ (data?.tree ?? []);
	const list = all.filter((f) => f.type === 'blob' && (f.size ?? 0) >= MIN_BYTES && shelf(f.path)).map((f) => ({ path: f.path, size: f.size ?? 0 }));
	if (!list.length) throw new SourceError(502, `${NAME} sent no pages.`);
	tree = { at: Date.now(), files: list };
	return list;
}

/** @param {string} path */
const shelf = (path) => SHELVES.find((s) => s.path.test(path)) ?? null;

/** a page's title from its file name: "dungeon-seeds.md" → "Dungeon Seeds", "cas-1.md" → "CAS-1" @param {string} path */
function nameOf(path) {
	const base = /** @type {string} */ (path.split('/').pop()).replace(/\.md$/, '');
	if (/^cas-\d+$/i.test(base)) return base.toUpperCase();
	return base.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** @param {string} path the page on the website */
const siteUrl = (path) => SITE + path.replace(/\.md$/, '/');

/** @param {string} q */
export async function search(q) {
	const words = q.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
	const browse = words.every((w) => ['cairn', 'all', 'everything'].includes(w));
	const list = (await files()).filter((f) => {
		if (browse) return true;
		const hay = `${f.path.replace(/[/-]/g, ' ')} ${shelf(f.path)?.label}`.toLowerCase();
		return words.every((w) => hay.includes(w.replace(/s$/, '')));
	});
	const order = (/** @type {string} */ p) => SHELVES.findIndex((s) => s.path.test(p));
	return list
		.sort((a, b) => order(a.path) - order(b.path) || a.path.localeCompare(b.path))
		.slice(0, MAX_RESULTS)
		.map((f) => ({ id: f.path, title: nameOf(f.path), author: f.path.startsWith('adventures/first-party/') ? 'Yochai Gal' : null, detail: `${shelf(f.path)?.label} · ${LICENSE}`, url: siteUrl(f.path) }));
}

/**
 * A page of Jekyll Markdown as plain Markdown: no front matter, template tags, attribute lists, pictures or links
 * within the site (their words are kept).
 * @param {string} raw
 */
function clean(raw) {
	return raw
		.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
		.replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g, '')
		.replace(/^\s*\{:[^}]*\}\s*$/gm, '')
		.replace(/\{:[^}]*\}/g, '')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/<\/?(?:div|span|details|summary|figure|figcaption|img|br|hr)\b[^>]*>/gi, '')
		.replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/** @param {string} id a page's path in the repository */
export async function text(id) {
	const page = (await files()).find((f) => f.path === id);
	if (!page) throw new SourceError(404, `${NAME} offers no such page.`);
	const raw = String(await fetchSource(RAW + id.split('/').map(encodeURIComponent).join('/'), { as: 'text', maxBytes: 2_000_000, label: NAME }));
	const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw)?.[1] ?? '';
	if (/^redirect_to:/m.test(front)) throw new SourceError(404, 'That page only points to somewhere else.');
	if (/reproduced with permission|originally by/i.test(raw)) throw new SourceError(403, "That page is someone else's work shown on the Cairn site with permission, not under its licence, so it can't be imported.");
	if (shelf(id)?.ownLicence && !/CC[- ]BY[- ]SA/i.test(raw)) throw new SourceError(403, "That hack doesn't say it is under the Cairn site's licence, so it can't be imported.");
	let body = clean(raw);
	const title = (/^title:\s*"?(.+?)"?\s*$/m.exec(front)?.[1] ?? /^#\s+(.+)$/m.exec(body)?.[1] ?? nameOf(id)).trim();
	// the title names the text; it is not one of its sections
	body = body.replace(new RegExp(`^#\\s+${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm'), '').trim();
	const credits = /\*\*Credits:\*\*\s*(.+)/.exec(raw)?.[1]?.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
	return {
		title,
		notes: ['Pictures and maps are left out; the page on the Cairn site has them.'],
		body,
		details: {
			source: NAME,
			sourceUrl: siteUrl(id),
			title,
			author: credits || (id.startsWith('adventures/first-party/') ? 'Yochai Gal' : 'Yochai Gal and Cairn contributors'),
			publisher: 'Cairn Press',
			license: LICENSE,
			rights: `Licensed ${LICENSE} (https://creativecommons.org/licenses/by-sa/4.0/): reuse must credit the authors and share alike. Source files: https://github.com/${REPO}/blob/main/${id}`,
			language: 'English',
			identifier: id
		}
	};
}
