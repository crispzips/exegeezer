import { SourceError, fetchSource, sleep } from './http.js';
import { htmlToMarkdown, decodeEntities } from './html.js';
import { pdfToMarkdown, PdfError } from '#lib/utilities/pdfToMarkdown.js';
import { datedAs, dayRange } from './years.js';

/**
 * arXiv, Cornell's open archive of preprints in physics, mathematics, computer science, biology, statistics, finance and economics.
 * Search is arXiv's own Atom API. A paper is read whole: from arXiv's own HTML edition where there is one (arxiv.org/html, made from
 * the LaTeX source, so it keeps sections and equations), else from ar5iv (the same, for older papers), else from the PDF's text layer.
 */

const NAME = 'arXiv';
const API = 'https://export.arxiv.org/api/query';
const SEARCH_LIMIT = 20;
/** arXiv asks API users for no more than one request every three seconds */
const API_GAP_MS = 3100;
const MAX_HTML_BYTES = 12_000_000;
const MAX_PDF_BYTES = 30_000_000;
const MAX_PDF_PAGES = 1500;
const RIGHTS =
	'Each arXiv paper’s author chooses its licence; this paper’s licence is shown with it. Credit its authors and follow the licence’s terms. Where it is arXiv’s standard licence, the paper may be read and shared, not republished.';

/** arXiv's own licence pages, in words */
const LICENCES = /** @type {Record<string, string>} */ ({
	'http://arxiv.org/licenses/nonexclusive-distrib/1.0/':
		'arXiv’s non-exclusive licence to distribute',
	'http://arxiv.org/licenses/assumed-1991-2003/':
		'arXiv’s assumed licence to distribute (papers of 1991 to 2003)'
});

/** a new-style id (`2301.12345`) or an old-style one (`hep-th/9901001`), with an optional version */
const ID = /^(?:\d{4}\.\d{4,5}|[a-z]+(?:-[a-z]+)*(?:\.[A-Z]{2})?\/\d{7})(?:v\d{1,3})?$/;

let lastApiCall = 0;
let gate = Promise.resolve();

/**
 * One request to arXiv's API at a time, three seconds apart.
 * @param {string} url
 * @returns {Promise<string>}
 */
function politeApi(url) {
	const run = gate.then(async () => {
		const wait = lastApiCall + API_GAP_MS - Date.now();
		if (wait > 0) await sleep(wait);
		try {
			return await fetchSource(url, { as: 'text', label: NAME, timeoutMs: 30000 });
		} finally {
			lastApiCall = Date.now();
		}
	});
	gate = run.then(
		() => undefined,
		() => undefined
	);
	return run;
}

/** @param {string | undefined} s */
const plain = (s) =>
	decodeEntities((s ?? '').replace(/<[^>]*>/g, ''))
		.replace(/\s+/g, ' ')
		.trim();

/** @param {string} q the user's words, with the search syntax taken out */
const words = (q) =>
	q
		.replace(/["():[\]{}^~*?\\/!&|+-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** words too common for arXiv's search, which then finds nothing when they are required */
const COMMON = new Set([
	'a',
	'an',
	'the',
	'is',
	'are',
	'was',
	'were',
	'of',
	'to',
	'in',
	'on',
	'for',
	'and',
	'or',
	'all',
	'you',
	'we',
	'by',
	'with',
	'from',
	'at',
	'as',
	'it',
	'its',
	'this',
	'that'
]);

/** @param {string} w the user's words: every telling word is required, unless that leaves none */
export function terms(w) {
	const all = w.split(' ');
	const telling = all.filter((t) => !COMMON.has(t.toLowerCase()));
	return (telling.length ? telling : all).map((t) => `all:${t}`).join(' AND ');
}

/**
 * The papers in an Atom feed from arXiv's API.
 * @param {string} xml
 */
export function parseFeed(xml) {
	return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((e) => {
		const entry = e[1];
		/** @param {RegExp} re */
		const one = (re) => plain(re.exec(entry)?.[1]);
		const url = one(/<id>([\s\S]*?)<\/id>/);
		const id = url.replace(/^https?:\/\/arxiv\.org\/abs\//, '').replace(/v\d+$/, '');
		return {
			id,
			title: one(/<title[^>]*>([\s\S]*?)<\/title>/),
			summary: one(/<summary[^>]*>([\s\S]*?)<\/summary>/),
			authors: [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((a) => plain(a[1])),
			published: one(/<published>([\s\S]*?)<\/published>/).slice(0, 10),
			category: /<arxiv:primary_category[^>]*term="([^"]+)"/.exec(entry)?.[1] ?? '',
			doi: one(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/),
			journal: one(/<arxiv:journal_ref[^>]*>([\s\S]*?)<\/arxiv:journal_ref>/)
		};
	});
}

/** @param {string[]} names */
const authorLine = (names) =>
	names.length ? `${names.slice(0, 4).join(', ')}${names.length > 4 ? ', et al.' : ''}` : null;

/** arXiv's own way to bound a search by the day a paper was submitted @param {string} query @param {number} [from] @param {number} [to] */
function submittedIn(query, from, to) {
	const r = dayRange(from, to);
	if (!r.from && !r.to) return query;
	const stamp = (/** @type {string | null} */ d, /** @type {string} */ open, /** @type {string} */ time) => (d ? d.replaceAll('-', '') + time : open);
	return `(${query}) AND submittedDate:[${stamp(r.from, '000101010000', '0000')} TO ${stamp(r.to, '999912312359', '2359')}]`;
}

/** @param {string} q @param {{ from?: number, to?: number }} [years] only papers submitted in these years */
export async function search(q, { from, to } = {}) {
	const w = words(q);
	if (!w) return [];
	const params = new URLSearchParams({
		search_query: submittedIn(terms(w), from, to),
		max_results: String(SEARCH_LIMIT),
		sortBy: 'relevance'
	});
	const xml = await politeApi(`${API}?${params}`);
	return parseFeed(xml)
		.filter((p) => p.id && p.title)
		.map((p) => ({
			id: p.id,
			title: p.title,
			author: authorLine(p.authors),
			detail: [p.published.slice(0, 4), p.category].filter(Boolean).join(' · '),
			url: `https://arxiv.org/abs/${p.id}`,
			...datedAs(p.published.slice(0, 4))
		}));
}

/**
 * LaTeXML's HTML, as arxiv.org/html and ar5iv serve it, made ready for htmlToMarkdown: each formula becomes its TeX
 * (the `alttext`) between dollar signs, and the abstract's heading is made a section heading like the rest.
 * @param {string} html
 */
export function prepareHtml(html) {
	// the paper itself, without the page around it (menus, contents list, issue-report box)
	const body =
		/<article\b[^>]*\bltx_document\b[\s\S]*<\/article>/i.exec(html)?.[0] ??
		/<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ??
		html;
	return body
		.replace(/<math\b[^>]*?\balttext="([^"]*)"[^>]*>[\s\S]*?<\/math>/gi, (_, tex) => {
			const t = decodeEntities(String(tex)).replace(/\s+/g, ' ').trim();
			// the TeX goes in as text, so keep it from being read as markup
			return t ? `$${t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}$` : '';
		})
		.replace(/<h6\b([^>]*\bltx_title_abstract\b[^>]*)>([\s\S]*?)<\/h6>/gi, '<h2$1>$2</h2>');
}

/** @param {string} html */
export const htmlToText = (html) => htmlToMarkdown(prepareHtml(html), { baseLevel: 1 }).trim();

/**
 * The paper's HTML edition, from the first place that has one; null if none does.
 * @param {string} id
 */
async function fetchHtml(id) {
	for (const url of [`https://arxiv.org/html/${id}`, `https://ar5iv.labs.arxiv.org/html/${id}`]) {
		try {
			const html = await fetchSource(url, {
				as: 'text',
				label: NAME,
				maxBytes: MAX_HTML_BYTES,
				timeoutMs: 60000
			});
			if (/ltx_(?:document|page_main)/.test(html)) return { html, from: url };
		} catch (e) {
			if (!(e instanceof SourceError) || ![403, 404, 413].includes(e.status)) throw e;
		}
	}
	return null;
}

/** @param {string} id */
export async function text(id) {
	if (!ID.test(id)) throw new SourceError(400, `That is not an ${NAME} paper.`);
	const bare = id.replace(/v\d+$/, '');
	const paper = parseFeed(await politeApi(`${API}?${new URLSearchParams({ id_list: id })}`))[0];
	if (!paper || !paper.title) throw new SourceError(404, `${NAME} has no such paper.`);

	let body = '';
	let route = '';
	const edition = await fetchHtml(id);
	if (edition) {
		body = htmlToText(edition.html);
		route = edition.from.includes('ar5iv') ? 'ar5iv’s HTML edition' : 'its HTML edition';
	}
	if (body.replace(/\s/g, '').length < 400) {
		try {
			const raw = await fetchSource(`https://arxiv.org/pdf/${id}`, {
				as: 'bytes',
				label: NAME,
				maxBytes: MAX_PDF_BYTES,
				timeoutMs: 120000
			});
			const pdf = await pdfToMarkdown(raw, { maxPages: MAX_PDF_PAGES });
			body = pdf.markdown;
			route = `its PDF, ${pdf.pages} pages read as text, with running headers and page numbers dropped, lines joined into paragraphs and larger type made headings, which may be imperfect`;
		} catch (e) {
			if (e instanceof PdfError)
				throw new SourceError(e.code === 'too-long' ? 413 : 502, e.message);
			throw e;
		}
	}
	if (body.replace(/\s/g, '').length < 40)
		throw new SourceError(502, `${NAME} has no text for this paper that could be read.`);
	if (paper.summary && !/^#{1,6}\s*abstract\b/im.test(body))
		body = `# Abstract\n\n${paper.summary}\n\n${body}`;

	// the licence is on the paper's own page, not in the API
	const abs = await fetchSource(`https://arxiv.org/abs/${id}`, {
		as: 'text',
		label: NAME,
		maxBytes: 1_000_000
	}).catch(() => '');
	const licence =
		/<a[^>]*href="(https?:\/\/(?:creativecommons\.org|arxiv\.org\/licenses)[^"]*)"/i.exec(
			abs
		)?.[1] ?? '';

	return {
		title: paper.title,
		notes: [
			`Read whole from ${route}. Figures, tables and the reference list are left out; formulas are given as TeX between dollar signs.`
		],
		body,
		details: {
			source: NAME,
			sourceUrl: `https://arxiv.org/abs/${bare}`,
			title: paper.title,
			author: paper.authors.join('; '),
			published: paper.published,
			publisher: NAME,
			citation: [paper.journal, paper.category && `arXiv:${bare} [${paper.category}]`]
				.filter(Boolean)
				.join(' · '),
			identifier: [`arXiv:${bare}`, paper.doi && `doi:${paper.doi}`].filter(Boolean).join('; '),
			license: LICENCES[licence] ?? (licence || 'arXiv’s standard licence (see the paper’s page)'),
			rights: RIGHTS
		}
	};
}
