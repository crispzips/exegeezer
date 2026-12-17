import { SourceError, fetchSource } from './http.js';
import { linesToMarkdown } from './ocrLayout.js';
import { correctOcr } from './ocrCorrect.js';
import { datedAs, dayRange } from './years.js';

/**
 * Wellcome Collection, the London library and museum of the history of medicine and health. Its digitised books are searched through
 * the catalogue API; only those that are open online and carry a free licence (Public Domain Mark, CC0 or CC-BY) are offered. A book is
 * read whole from the OCR Wellcome serves for it. Its per-page line files give each line's text and place, and ocrLayout.js
 * makes paragraphs and headings from the places; if those cannot be had, the book's plain OCR text (one unbroken run) is cut into
 * paragraphs at sentence ends instead.
 */

const NAME = 'Wellcome Collection';
const API = 'https://api.wellcomecollection.org/catalogue/v2/works';
const TEXT_API = 'https://api.wellcomecollection.org/text/v1';
const SEARCH_LIMIT = 20;
const MAX_TEXT_BYTES = 40_000_000;
const MANIFEST = 'https://iiif.wellcomecollection.org/presentation/v3';
const MAX_PAGES = 1500;
/** page files fetched at once */
const PARALLEL = 6;
/** the share of pages that may fail before the line route is given up */
const MAX_FAILED = 0.1;
/** the licences under which a work is offered */
const FREE = ['pdm', 'cc0', 'cc-by'];
const LICENCES = /** @type {Record<string, string>} */ ({
	pdm: 'Public Domain Mark (no known copyright)',
	cc0: 'CC0 (public domain dedication)',
	'cc-by': 'CC BY 4.0 (credit Wellcome Collection and the author)'
});
const RIGHTS =
	'Wellcome Collection offers these digitised books free of known copyright (Public Domain Mark, CC0) or under CC BY. Credit Wellcome Collection and the library that holds the original. The text is machine-read from page images, so it contains mistakes.';
/** a work id: eight letters and digits */
const ID = /^[a-z0-9]{8}$/;
/** the Wellcome catalogue's own page of a work */
const workUrl = (/** @type {string} */ id) => `https://wellcomecollection.org/works/${id}`;

/** @param {string} q */
const words = (q) => q.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * @typedef {{ id?: string, title?: string, contributors?: { agent?: { label?: string }, primary?: boolean }[], production?: { dates?: { label?: string }[], label?: string }[], languages?: { label?: string }[], items?: { locations?: { url?: string, locationType?: { id?: string }, license?: { id?: string }, accessConditions?: { status?: { id?: string } }[] }[] }[], notes?: { contents?: string[], noteType?: { id?: string } }[] }} Work
 */

/**
 * The first digital location of a work that is open, freely licensed and a IIIF manifest.
 * @param {Work} work
 */
export function openLocation(work) {
	for (const item of work.items ?? [])
		for (const loc of item.locations ?? []) {
			const free = FREE.includes(loc.license?.id ?? '');
			const open = (loc.accessConditions ?? []).some((a) => a.status?.id === 'open');
			if (loc.locationType?.id === 'iiif-presentation' && free && open && loc.url)
				return { url: loc.url, license: /** @type {string} */ (loc.license?.id) };
		}
	return null;
}

/** The b-number (the library's own id of a digitised book) in a manifest address. @param {string} url */
export const bNumber = (url) => /\/(b\d{7,8}[0-9x])(?:[/?#]|$)/i.exec(url)?.[1].toLowerCase() ?? '';

/** @param {Work} w */
const authors = (w) => {
	const all = (w.contributors ?? []).map((c) => c.agent?.label ?? '').filter(Boolean);
	const primary = (w.contributors ?? []).filter((c) => c.primary).map((c) => c.agent?.label ?? '');
	return (primary.length ? primary : all.slice(0, 1)).filter(Boolean);
};

/** @param {Work} w */
const year = (w) => w.production?.[0]?.dates?.[0]?.label ?? '';

/**
 * Wellcome's OCR arrives as one long line. Cut it into paragraphs at the end of a sentence once about this many characters have passed.
 * @param {string} raw
 * @param {number} [size]
 */
export function toParagraphs(raw, size = 1200) {
	const flat = raw
		.replace(/\r/g, '')
		.replace(/\s+/g, ' ')
		.replace(/(\w)- (?=[a-z])/g, '$1')
		.trim();
	/** @type {string[]} */
	const out = [];
	let rest = flat;
	while (rest.length > size) {
		const tail = rest.slice(size);
		const end = tail.search(/[.!?]["”’']? (?=[A-Z])/);
		// no sentence end for a long way: cut at a space instead
		const cut = end >= 0 && end < size ? size + end + 1 : size + Math.max(0, tail.indexOf(' '));
		out.push(rest.slice(0, cut).trim());
		rest = rest.slice(cut);
	}
	if (rest.trim()) out.push(rest.trim());
	return out.join('\n\n');
}

/** labelled stretches that are not parts of the text */
const NOT_A_SECTION =
	/cover|title\s*page|end\s*sheet|blank|spine|fore-?edge|binding|front\s*matter|back\s*matter|plate|illustration|^\W*$/i;

/**
 * What the manifest says of the book's parts: the pages of its printed contents, and where each labelled stretch (Preface, Index…)
 * begins. Wellcome labels these for most digitised books.
 * @param {any} manifest
 * @returns {import('./ocrLayout.js').Guide}
 */
export function guideOf(manifest) {
	/** @type {string[]} */
	const canvases = (manifest?.items ?? []).map((/** @type {any} */ c) => String(c?.id ?? ''));
	/** @type {{ page: number, label: string }[]} */
	const marks = [];
	/** @type {number[]} */
	const contentsPages = [];
	for (const r of manifest?.structures ?? []) {
		const label = String(Object.values(r?.label ?? {}).flat()[0] ?? '')
			.replace(/\s+/g, ' ')
			.trim();
		const pages = (r?.items ?? [])
			.map((/** @type {any} */ i) => canvases.indexOf(String(i?.id ?? '')))
			.filter((/** @type {number} */ n) => n >= 0);
		if (!label || !pages.length) continue;
		if (/contents/i.test(label)) contentsPages.push(...pages);
		if (!NOT_A_SECTION.test(label) && marks[marks.length - 1]?.label !== label)
			marks.push({ page: Math.min(...pages), label });
	}
	return { contentsPages: [...new Set(contentsPages)].sort((a, b) => a - b), marks };
}

/**
 * The lines of every page of a book, from Wellcome's per-page line files; null if the pages cannot be had (so the plain text is used).
 * @param {string} b the book's b-number
 * @returns {Promise<{ pages: import('./ocrLayout.js').Line[][], guide: import('./ocrLayout.js').Guide } | null>}
 */
async function fetchPages(b) {
	/** @type {any} */
	let manifest;
	try {
		manifest = await fetchSource(`${MANIFEST}/${b}`, {
			label: NAME,
			maxBytes: 40_000_000,
			timeoutMs: 60000
		});
	} catch {
		return null;
	}
	/** @type {string[]} */
	const urls = (manifest?.items ?? [])
		.map((/** @type {any} */ c) => c?.annotations?.[0]?.id)
		.filter(
			(/** @type {unknown} */ u) =>
				typeof u === 'string' && u.startsWith('https://iiif.wellcomecollection.org/')
		);
	if (!urls.length || urls.length > MAX_PAGES) return null;

	/** @type {import('./ocrLayout.js').Line[][]} */
	const pages = new Array(urls.length);
	let failed = 0;
	let next = 0;
	const worker = async () => {
		while (next < urls.length && failed <= urls.length * MAX_FAILED) {
			const i = next++;
			let page = null;
			for (let tries = 0; tries < 2 && !page; tries++) {
				try {
					page = await fetchSource(urls[i], { label: NAME, timeoutMs: 30000 });
				} catch (e) {
					// a page with no text has no file
					if (e instanceof SourceError && e.status === 404) page = { items: [] };
				}
			}
			if (!page) failed++;
			pages[i] = (page?.items ?? []).flatMap((/** @type {any} */ a) => {
				const box = /xywh=(\d+),(\d+),(\d+),(\d+)/.exec(String(a?.target ?? ''));
				const t = a?.body?.value;
				return box && typeof t === 'string'
					? [{ text: t, x: +box[1], y: +box[2], w: +box[3], h: +box[4] }]
					: [];
			});
		}
	};
	await Promise.all(Array.from({ length: PARALLEL }, worker));
	return failed > urls.length * MAX_FAILED ? null : { pages, guide: guideOf(manifest) };
}

/** @param {string} q @param {{ from?: number, to?: number }} [years] only works made in these years */
export async function search(q, { from, to } = {}) {
	const w = words(q);
	if (!w) return [];
	const params = new URLSearchParams({
		query: w,
		workType: 'a',
		'items.locations.accessConditions.status': 'open',
		'items.locations.locationType': 'iiif-presentation',
		'items.locations.license': FREE.join(','),
		include: 'contributors,production,languages',
		pageSize: String(SEARCH_LIMIT)
	});
	const days = dayRange(from, to);
	if (days.from) params.set('production.dates.from', days.from);
	if (days.to) params.set('production.dates.to', days.to);
	const data = await fetchSource(`${API}?${params}`, { label: NAME });
	return /** @type {Work[]} */ (data?.results ?? [])
		.filter((r) => r.id && r.title)
		.map((r) => ({
			id: /** @type {string} */ (r.id),
			title: /** @type {string} */ (r.title).replace(/\s+/g, ' ').trim(),
			author: authors(r).join(', ') || null,
			detail: [
				year(r),
				r.languages
					?.map((l) => l.label)
					.filter(Boolean)
					.join(', ')
			]
				.filter(Boolean)
				.join(' · '),
			url: workUrl(/** @type {string} */ (r.id)),
			...datedAs(year(r))
		}));
}

/** @param {string} id */
export async function text(id) {
	if (!ID.test(id)) throw new SourceError(400, `That is not a ${NAME} work.`);
	const work = /** @type {Work} */ (
		await fetchSource(
			`${API}/${id}?${new URLSearchParams({ include: 'items,contributors,production,languages,notes' })}`,
			{ label: NAME }
		)
	);
	const loc = openLocation(work);
	const b = loc && bNumber(loc.url);
	if (!loc || !b)
		throw new SourceError(403, `${NAME} does not offer this work as open, freely licensed text.`);
	let body = '';
	let byLayout = false;
	const book = await fetchPages(b);
	if (book) {
		body = linesToMarkdown(book.pages, book.guide);
		byLayout = body.replace(/\s/g, '').length >= 200;
	}
	if (!byLayout) {
		const raw = /** @type {string} */ (
			await fetchSource(`${TEXT_API}/${b}`, {
				as: 'text',
				label: NAME,
				maxBytes: MAX_TEXT_BYTES,
				timeoutMs: 120000
			})
		);
		body = toParagraphs(raw);
	}
	if (body.replace(/\s/g, '').length < 200)
		throw new SourceError(502, `${NAME} has no text for this work that could be read.`);

	const mended = correctOcr(body);
	body = mended.text;
	const fixed = mended.changes.reduce((n, c) => n + c.count, 0);

	const title = (work.title ?? '').replace(/\s+/g, ' ').trim();
	const holder = work.notes
		?.find((n) => n.noteType?.id === 'location-of-original')
		?.contents?.join(' ');
	return {
		title,
		notes: [
			...(fixed
				? [
						`${fixed} misread words (such as “tlie” for “the”) were mended automatically; others remain.`
					]
				: []),
			byLayout
				? 'Read whole from Wellcome Collection’s machine-read text of the page images. Paragraphs and headings are worked out from where each line sits on its page, with running heads and page numbers dropped, so some are wrong; misreadings are common, especially in old type. Figures and plates are left out.'
				: 'Read whole from Wellcome Collection’s machine-read text of the page images, which comes without page layout: paragraphs are cut at sentence ends and there are no headings. Misreadings are common, especially in old type.'
		],
		body,
		details: {
			source: NAME,
			sourceUrl: workUrl(id),
			title,
			author: authors(work).join('; '),
			published: year(work),
			publisher: work.production?.[0]?.label ?? NAME,
			identifier: [`wellcome:${id}`, b].join('; '),
			license: LICENCES[loc.license] ?? loc.license,
			rights: holder ? `${RIGHTS} ${holder}` : RIGHTS
		}
	};
}
