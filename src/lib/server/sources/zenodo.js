import { SourceError, fetchSource } from './http.js';
import { htmlToMarkdown } from './html.js';
import { reflow } from './reflow.js';
import { correctOcr } from './ocrCorrect.js';
import { pdfToMarkdown, PdfError } from '#lib/utilities/pdfToMarkdown.js';
import { plain, MAX_BYTES, MAX_PDF_BYTES, kindOf, pickFile, withinCap } from './zenodo-rows.js';
import { ocrPdf, OcrError } from '../ocrPdf.js';
import { datedAs, dayRange } from './years.js';

/**
 * Zenodo, the open repository of CERN and OpenAIRE: datasets, papers, editions and corpora deposited by researchers. Only records
 * that have a file in a readable form are offered, openly accessible ones only: plain text, Markdown or HTML first, else a PDF
 * with a text layer (read with pdfToMarkdown; a scan is refused). A text is read whole from that file in one request.
 */

const NAME = 'Zenodo';
const API = 'https://zenodo.org/api/records';
const SEARCH_LIMIT = 20;
/** Zenodo's search is slow (6 to 30 seconds is usual), so it is waited for, and a search just made is remembered for a while */
const SEARCH_TIMEOUT_MS = 70000;
const REMEMBER_MS = 10 * 60 * 1000;
/** @type {Map<string, { at: number, results: import('./index.js').SourceResult[] }>} */
const remembered = new Map();
const MAX_PDF_PAGES = 1500;
const RIGHTS =
	'Zenodo records are deposited by their authors, who choose the licence; this record’s licence is shown with it. Credit the people named as its authors and follow the licence’s terms.';

/** @type {Promise<string> | undefined} */
let token;

/**
 * The optional ZENODO_TOKEN (a read-only personal access token); with it Zenodo treats us as a known client. Only ever sent to zenodo.org.
 * (Imported lazily so this module can also run outside SvelteKit, where the process environment is read instead.)
 * @returns {Promise<Record<string, string>>}
 */
async function authHeaders() {
	token ??= import('$app/env/private').then(
		(env) => String(/** @type {any} */ (env).ZENODO_TOKEN ?? ''),
		() => process.env.ZENODO_TOKEN ?? ''
	);
	const t = (await token).trim();
	return t ? { Authorization: `Bearer ${t}` } : {};
}

export { pickFile };

/** @param {number} bytes */
const kb = (bytes) =>
	bytes < 1_000_000
		? `${Math.max(1, Math.round(bytes / 1000))} KB`
		: `${(bytes / 1_000_000).toFixed(1)} MB`;

/** @param {string} q the user's words, with the search syntax taken out */
const words = (q) =>
	q
		.replace(/["():[\]{}^~*?\\/!&|+-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** @param {string} s HTML from a description */
const plainText = (s) => htmlToMarkdown(s, { baseLevel: 6 }).replace(/\s+/g, ' ').trim();

/** a record id, then a colon, then a file name: `20925175:PMR87.txt` */
const ID = /^(\d{1,12}):([^/\\\0]{1,250})$/;

/** a `like` pattern for a word, with its own % and _ made plain @param {string} w */
const like = (w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** @type {{ at: number, loaded: boolean } | null} */
let catalogueState = null;

/**
 * A search of the catalogue in the database (the `zenodo_record` table, loaded by `scripts/zenodo-catalogue.mjs`), which is
 * instant; null where the catalogue has not been loaded, so that the live search of Zenodo is used instead.
 * @param {string} q @param {number} [from] @param {number} [to] only records published in these years
 * @returns {Promise<import('./index.js').SourceResult[] | null>}
 */
async function catalogueSearch(q, from, to) {
	const terms = plain(q).split(/\s+/).filter(Boolean).slice(0, 8);
	if (!terms.length) return [];
	const [{ sql }, { db }] = await Promise.all([import('drizzle-orm'), import('../db/index.js')]);
	if (!catalogueState || Date.now() - catalogueState.at > 60_000) {
		/** @type {boolean} */
		let loaded;
		try {
			loaded = /** @type {any} */ (await db.execute(sql`select 1 from zenodo_record limit 1`)).length > 0;
		} catch {
			loaded = false;
		}
		catalogueState = { at: Date.now(), loaded };
	}
	if (!catalogueState.loaded) return null;
	const phrase = terms.join(' ');
	const where = terms.map((w) => sql`haystack like ${like(w)}`);
	if (Number.isInteger(from)) where.push(sql`(year is null or year >= ${from})`);
	if (Number.isInteger(to)) where.push(sql`(year is null or year <= ${to})`);
	const rows = /** @type {any[]} */ (
		await db.execute(sql`
			select recid, file_key, size, title, author, year, lang, license,
				case when haystack like ${phrase + ' %'} then 2 when haystack like ${'%' + phrase + '%'} then 3 else 4 end as rank
			from zenodo_record
			where ${sql.join(where, sql` and `)}
			order by (recid::text = ${q.trim()}) desc, rank, length(title), recid
			limit ${SEARCH_LIMIT}`)
	);
	return rows.map((r) => ({
		id: `${r.recid}:${r.file_key}`,
		title: r.title,
		author: r.author || null,
		detail: [r.year ? String(r.year) : '', r.lang, r.license, `${r.file_key} (${kb(Number(r.size))})`].filter(Boolean).join(' · '),
		url: `https://zenodo.org/records/${r.recid}`,
		...datedAs(r.year ? String(r.year) : '')
	}));
}

/** @param {string} q @param {{ from?: number, to?: number }} [years] only records published in these years */
export async function search(q, { from, to } = {}) {
	const w = words(q);
	if (!w) return [];
	const fromCatalogue = await catalogueSearch(q, from, to);
	if (fromCatalogue) return fromCatalogue;
	const days = dayRange(from, to);
	const key = `${w.toLowerCase()}|${days.from}|${days.to}`;
	const hit = remembered.get(key);
	if (hit && Date.now() - hit.at < REMEMBER_MS) return hit.results;
	const params = new URLSearchParams({
		q: `(${w}) AND (filetype:txt OR filetype:md OR filetype:html OR filetype:pdf)${days.from || days.to ? ` AND publication_date:[${days.from ?? '*'} TO ${days.to ?? '*'}]` : ''}`,
		size: '25',
		access_status: 'open',
		sort: 'bestmatch'
	});
	const data = await fetchSource(`${API}?${params}`, {
		label: NAME,
		timeoutMs: SEARCH_TIMEOUT_MS,
		headers: await authHeaders()
	});
	/** @type {import('./index.js').SourceResult[]} */
	const out = [];
	for (const h of data?.hits?.hits ?? []) {
		const file = pickFile(h.files ?? []);
		if (!file) continue;
		const m = h.metadata ?? {};
		out.push({
			id: `${h.id}:${file.key}`,
			title: String(m.title ?? h.id),
			author:
				(m.creators ?? [])
					.map((/** @type {any} */ c) => c.name)
					.filter(Boolean)
					.join('; ') || null,
			detail: [
				String(m.publication_date ?? '').slice(0, 4),
				m.language,
				m.license?.id,
				`${file.key} (${kb(file.size)})`
			]
				.filter(Boolean)
				.join(' · '),
			url: h.links?.self_html ?? `https://zenodo.org/records/${h.id}`,
			...datedAs(String(m.publication_date ?? '').slice(0, 4))
		});
		if (out.length >= SEARCH_LIMIT) break;
	}
	if (remembered.size >= 100)
		remembered.delete(/** @type {string} */ (remembered.keys().next().value));
	remembered.set(key, { at: Date.now(), results: out });
	return out;
}

/** @param {string} id a record id and file name, like `20925175:PMR87.txt` */
export async function text(id) {
	const parts = ID.exec(id);
	if (!parts) throw new SourceError(400, `That is not a ${NAME} text.`);
	const [, recid, key] = parts;
	const rec = await fetchSource(`${API}/${recid}`, { label: NAME, headers: await authHeaders() });
	const m = rec?.metadata;
	if (!m) throw new SourceError(404, `${NAME} has no such record.`);
	if (m.access_right && m.access_right !== 'open')
		throw new SourceError(403, 'That record is not openly accessible.');
	/** @type {import('./zenodo-rows.js').ZFile | undefined} */
	const file = (rec.files ?? []).find((/** @type {import('./zenodo-rows.js').ZFile} */ f) => f.key === key);
	const kind = file && kindOf(file.key);
	if (!file || !kind) throw new SourceError(404, 'That record has no such readable file.');
	if (!withinCap(file.key, file.size)) throw new SourceError(413, 'That text is too large to import.');
	const isPdf = kind === 'pdf';
	const raw = await fetchSource(`${API}/${recid}/files/${encodeURIComponent(key)}/content`, {
		as: isPdf ? 'bytes' : 'text',
		timeoutMs: isPdf ? 120000 : 60000,
		headers: await authHeaders(),
		maxBytes: isPdf ? MAX_PDF_BYTES : MAX_BYTES,
		label: NAME
	});
	/** @type {number | undefined} */
	let pdfPages;
	let pdfFixed = 0;
	let pdfOcred = false;
	let body;
	if (isPdf) {
		try {
			/** @type {Awaited<ReturnType<typeof pdfToMarkdown>>} */
			let pdf;
			try {
				pdf = await pdfToMarkdown(raw, { maxPages: MAX_PDF_PAGES });
			} catch (e) {
				if (!(e instanceof PdfError) || e.code !== 'no-text') throw e;
				// a scan with no text layer: our own OCR gives it one
				try {
					const scanned = await ocrPdf(raw, { languages: [String(m.language ?? '')] });
					pdf = await pdfToMarkdown(scanned, { maxPages: MAX_PDF_PAGES });
					pdfOcred = true;
				} catch (oe) {
					if (oe instanceof OcrError && oe.code !== 'unavailable') throw new SourceError(502, oe.message);
					throw e;
				}
			}
			// a PDF's text layer is often machine-read (OCR) from a scan, so misreadings are mended
			const mended = correctOcr(pdf.markdown);
			body = mended.text;
			pdfPages = pdf.pages;
			pdfFixed = mended.changes.reduce((n, c) => n + c.count, 0);
		} catch (e) {
			if (e instanceof PdfError) throw new SourceError(e.code === 'too-long' ? 413 : 502, e.message);
			throw e;
		}
	} else {
		body =
			kind === 'html'
				? htmlToMarkdown(raw, { baseLevel: 1 })
				: kind === 'md'
					? raw.replace(/\r\n?/g, '\n').trim()
					: reflow(raw);
	}
	if (kind === 'md') {
		// the shallowest heading becomes a top-level one
		const levels = [...body.matchAll(/^(#{1,6})\s/gm)].map((x) => x[1].length);
		const up = levels.length ? Math.min(...levels) - 1 : 0;
		if (up > 0) body = body.replace(/^#{1,6}(?=\s)/gm, (h) => h.slice(up));
	}
	if (body.replace(/\s/g, '').length < 40)
		throw new SourceError(
			502,
			`${NAME}’s file for this record has no text in it that could be read.`
		);
	const title = String(m.title ?? recid)
		.replace(/\s+/g, ' ')
		.trim();
	const creators = (m.creators ?? []).map((/** @type {any} */ c) => c.name).filter(Boolean);
	const licence = m.license?.id ?? '';
	const sourceUrl = rec.links?.self_html ?? `https://zenodo.org/records/${recid}`;
	return {
		title,
		notes: [
			`Read whole from the file ${key} of the Zenodo record ${m.doi ?? recid}${kind === 'txt' ? '; its line breaks were joined into paragraphs' : ''}${isPdf ? `; its ${pdfPages} pages were ${pdfOcred ? 'scans, read by our own OCR (so misreadings are likely), then taken as text' : 'read as text'}, with running headers and page numbers dropped, lines joined into paragraphs and larger type made headings, which may be imperfect${pdfFixed ? `; ${pdfFixed} misread words (such as “tlie” for “the”) were mended automatically, others may remain` : ''}` : ''}.`
		],
		body,
		details: {
			source: NAME,
			sourceUrl,
			title,
			author: creators.join('; '),
			published: String(m.publication_date ?? ''),
			publisher: NAME,
			citation: [
				m.resource_type?.title,
				m.description ? plainText(m.description).slice(0, 400) : ''
			]
				.filter(Boolean)
				.join(' · '),
			identifier: m.doi ?? recid,
			license: licence ? `${licence}${m.license?.title?.en ? ` (${m.license.title.en})` : ''}` : '',
			rights: licence ? RIGHTS : `${RIGHTS} This record states no licence.`,
			language: String(m.language ?? '')
		}
	};
}
