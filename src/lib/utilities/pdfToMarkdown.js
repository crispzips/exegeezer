/**
 * Read a PDF's text layer and return Markdown, one paragraph per line (the shape the rest of the app expects), with headings
 * written as "#" lines. Pure JavaScript (unpdf, a serverless build of Mozilla's pdf.js), so it runs on the server (the Zenodo
 * importer) and in the browser (uploads) alike. No OCR: a scanned PDF with no text layer is refused with a clear error.
 *
 * What is done with the text, in order:
 *  1. the text pieces of each page are gathered into lines (by position on the page);
 *  2. running headers, footers and page numbers (short lines at a page's top or bottom that recur on many pages) are dropped;
 *  3. lines set clearly larger than the body text, and short, become headings (the largest size is "#", the next "##", …);
 *  4. the other lines are joined into paragraphs (a line is joined to the one before unless a gap, an indent or a short line
 *     ending a sentence says a paragraph ended), mending words hyphenated at a line end, across page breaks too.
 * Known limit: pages set in several columns are read in the order the PDF stores them, which may not be the reading order.
 */

/** An error that can be shown to the user. `code` is 'no-text', 'encrypted', 'damaged' or 'too-long'. */
export class PdfError extends Error {
	/** @param {'no-text' | 'encrypted' | 'damaged' | 'too-long'} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

/** @typedef {{ text: string, x: number, y: number, size: number, width: number, block: number }} Line */
/** @typedef {{ str: string, x: number, y: number, size: number, width: number }} Piece */

/** pieces on the same line when their baselines are within this fraction of the type size */
const SAME_LINE = 0.4;
/** a column needs at least this many pieces, and this share of the page's characters, to count as one (a table's narrow number column does not) */
const MIN_COLUMN_PIECES = 6;
const MIN_COLUMN_SHARE = 0.2;

/** @type {{ next: number }} the numbers of the blocks (a page, or a column of a page, or a band across it) that lines belong to */
const blocks = { next: 0 };

/**
 * Gather text pieces into lines, top to bottom, each left to right, all of one block.
 * @param {Piece[]} pieces @param {number} block @returns {Line[]}
 */
function linesOf(pieces, block) {
	/** @type {{ y: number, size: number, parts: Piece[] }[]} */
	const rows = [];
	for (const p of pieces) {
		if (!p.str.trim() && !rows.length) continue;
		const row = rows.find((r) => Math.abs(r.y - p.y) <= Math.max(1, Math.min(r.size, p.size || r.size) * SAME_LINE));
		if (row) row.parts.push(p);
		else rows.push({ y: p.y, size: p.size, parts: [p] });
	}
	rows.sort((a, b) => b.y - a.y);
	/** @type {Line[]} */
	const lines = [];
	for (const row of rows) {
		row.parts.sort((a, b) => a.x - b.x);
		let text = '';
		let end = -Infinity;
		let big = 0;
		for (const p of row.parts) {
			// a gap wider than a fifth of the type size is a space (the PDF often has no space characters at all)
			if (text && p.x - end > p.size * 0.2 && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' ';
			text += p.str;
			end = p.x + p.width;
			if (p.str.trim()) big = Math.max(big, p.size);
		}
		text = text.replace(/\s+/g, ' ').trim();
		if (!text) continue;
		lines.push({ text, x: row.parts[0].x, y: row.y, size: big || row.size, width: end - row.parts[0].x, block });
	}
	return lines;
}

/**
 * The gutters of a page set in columns: vertical strips `[from, to]` that (all but a few pieces, such as a title or a footer
 * across the page) no text crosses, with a real column of text between each. A single column of text has none, nor does a table
 * whose narrow columns hold little text.
 * @param {Piece[]} pieces @returns {[number, number][]}
 */
function gutters(pieces) {
	const ink = pieces.filter((p) => p.str.trim() && p.width > 0);
	if (ink.length < MIN_COLUMN_PIECES * 2) return [];
	const lo = Math.floor(Math.min(...ink.map((p) => p.x)));
	const hi = Math.ceil(Math.max(...ink.map((p) => p.x + p.width)));
	const span = hi - lo;
	if (span < 100) return [];
	// how many pieces cross each point across the page
	const cover = new Int32Array(span + 2);
	for (const p of ink) {
		cover[Math.max(0, Math.floor(p.x) - lo)]++;
		cover[Math.min(span + 1, Math.ceil(p.x + p.width) - lo)]--;
	}
	const bodySize = mode(ink.map((p) => p.size)) || 10;
	const tolerance = Math.max(2, Math.floor(ink.length * 0.08));
	/** @type {[number, number][]} */
	let strips = [];
	let run = 0;
	let from = -1;
	for (let x = 0; x <= span; x++) {
		run += cover[x];
		const open = run <= tolerance && x > span * 0.1 && x < span * 0.9;
		if (open && from < 0) from = x;
		if ((!open || x === span) && from >= 0) {
			if (x - from >= Math.max(6, bodySize * 0.8)) strips.push([lo + from, lo + x]);
			from = -1;
		}
	}
	// keep only the strips with a real column on each side, narrowest first to go
	for (;;) {
		const cols = strips.length + 1;
		const owned = ink.map((p) => columnOf(p, strips));
		const chars = Array.from({ length: cols }, () => 0);
		const count = Array.from({ length: cols }, () => 0);
		ink.forEach((p, i) => {
			if (owned[i] >= 0) {
				chars[owned[i]] += p.str.length;
				count[owned[i]]++;
			}
		});
		const total = chars.reduce((a, b) => a + b, 0) || 1;
		const bad = chars.findIndex((c, k) => count[k] < MIN_COLUMN_PIECES || c / total < MIN_COLUMN_SHARE);
		if (bad < 0 || !strips.length) return strips;
		// drop the strip next to the weakest column (the narrower of its two, if both)
		const gone = bad === 0 ? 0 : bad === cols - 1 ? strips.length - 1 : strips[bad - 1][1] - strips[bad - 1][0] <= strips[bad][1] - strips[bad][0] ? bad - 1 : bad;
		strips = strips.filter((_, k) => k !== gone);
	}
}

/**
 * @param {Piece} p @param {[number, number][]} strips
 * @returns {number} its column (by where its middle falls), or -1 when it runs right across a gutter (a title, a wide caption;
 * a ragged line that only pokes into the gutter still belongs to its column)
 */
function columnOf(p, strips) {
	const middle = p.x + p.width / 2;
	let col = 0;
	for (const [from, to] of strips) {
		if (p.x < from && p.x + p.width > to) return -1;
		if (middle > (from + to) / 2) col++;
	}
	return col;
}

/**
 * One page's lines in reading order. On a page set in columns, each column is read top to bottom, left to right, and a line
 * that runs across the columns (a title, a wide caption) ends one stretch of columns and begins the next.
 * @param {any[]} items pdf.js text items @returns {Line[]}
 */
function pageLines(items) {
	/** @type {Piece[]} */
	const pieces = [];
	for (const it of items) {
		if (typeof it.str !== 'string' || !it.transform) continue;
		const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 0;
		pieces.push({ str: it.str, x: it.transform[4], y: it.transform[5], size, width: it.width ?? 0 });
	}
	const strips = gutters(pieces);
	if (!strips.length) return linesOf(pieces, blocks.next++);
	const across = linesOf(pieces.filter((p) => columnOf(p, strips) < 0), blocks.next++);
	/** @type {Line[]} */
	const out = [];
	for (let band = 0; band <= across.length; band++) {
		// the pieces below the band's upper line (if any) and above its lower one
		const upper = across[band - 1]?.y ?? Infinity;
		const lower = across[band]?.y ?? -Infinity;
		for (let col = 0; col <= strips.length; col++) {
			const here = pieces.filter((p) => columnOf(p, strips) === col && p.y < upper - 0.01 && p.y >= lower - 0.01 && p.str.trim());
			out.push(...linesOf(here, blocks.next++));
		}
		if (across[band]) out.push(across[band]);
	}
	return out;
}

/** @param {string} s a line, for comparing across pages: digits all alike, case and spacing ignored */
const shape = (s) => s.replace(/\d+/g, '#').replace(/\s+/g, ' ').toLowerCase();

/** @param {Line[]} lines @param {number} n @returns {Line[]} the n highest and n lowest lines on the page (columns make the reading order no guide) */
function edges(lines, n) {
	const byY = [...lines].sort((a, b) => b.y - a.y);
	return [...byY.slice(0, n), ...byY.slice(-n)];
}

/**
 * Drop running headers, footers and bare page numbers: lines among the first or last two of a page whose shape recurs on at
 * least a third of the pages (and at least three), and bare numbers or "Page 3 of 9" lines at a page's edge.
 * @param {Line[][]} pages @returns {Line[][]}
 */
function withoutRunning(pages) {
	const EDGE = 2;
	/** @type {Map<string, Set<number>>} */
	const seen = new Map();
	pages.forEach((lines, i) => {
		for (const l of edges(lines, EDGE)) {
			const key = shape(l.text);
			if (!seen.has(key)) seen.set(key, new Set());
			/** @type {Set<number>} */ (seen.get(key)).add(i);
		}
	});
	const need = Math.max(3, Math.ceil(pages.length / 3));
	const running = new Set([...seen].filter(([, on]) => on.size >= need).map(([k]) => k));
	const pageNumber = /^(?:page\s+)?[\divxlc]{1,6}(?:\s*(?:of|\/)\s*\d{1,6})?$|^[-–—\s]*\d{1,6}[-–—\s]*$/i;
	return pages.map((lines) =>
		lines.filter((l, _, all) => {
			const atEdge = edges(all, EDGE).includes(l);
			return !(atEdge && (running.has(shape(l.text)) || (pageNumber.test(l.text) && /\d/.test(l.text))));
		})
	);
}

/** @param {number[]} values @returns {number} the most common value (to a tenth), 0 for none */
function mode(values) {
	/** @type {Map<number, number>} */
	const count = new Map();
	for (const v of values) count.set(Math.round(v * 10) / 10, (count.get(Math.round(v * 10) / 10) ?? 0) + 1);
	return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

/** @param {string} s a paragraph or heading @returns {string} with leading Markdown marks made literal */
const literal = (s) => (/^(#{1,6}\s|>|[-+*]\s|\d+[.)]\s)/.test(s) ? `\\${s}` : s);

/**
 * Turn the lines of every page into Markdown.
 * @param {Line[][]} pages @returns {string}
 */
function toMarkdown(pages) {
	const all = pages.flat();
	// the body size: the commonest size, weighted by how much text is set in it
	const body = mode(all.flatMap((l) => Array(Math.max(1, Math.round(l.text.length / 10))).fill(l.size)));
	const headingSizes = [...new Set(all.filter((l) => l.size >= body * 1.15 && l.size > 0).map((l) => Math.round(l.size * 10) / 10))].sort((a, b) => b - a);
	/** @param {Line} l */
	const levelOf = (l) => {
		if (l.text.length > 140 || /[.,;]$/.test(l.text) || /^\d+$/.test(l.text)) return 0;
		const i = headingSizes.indexOf(Math.round(l.size * 10) / 10);
		return i < 0 ? 0 : Math.min(i + 1, 6);
	};
	const maxWidth = Math.max(0, ...all.filter((l) => !levelOf(l)).map((l) => l.width));
	// each block's own left margin (the right-hand column's is not the page's)
	/** @type {Map<number, number[]>} */
	const xs = new Map();
	for (const l of all) if (!levelOf(l)) xs.set(l.block, [...(xs.get(l.block) ?? []), l.x]);
	/** @param {Line} l */
	const leftOf = (l) => mode(xs.get(l.block) ?? [l.x]);

	/** @type {string[]} */
	const out = [];
	/** the paragraph being built: its text, and whether its last line looked like the end of one */
	let para = '';
	let lastEnds = false;
	let prev = /** @type {Line | null} */ (null);
	/** where the last heading line sat, to join a heading wrapped over lines */
	let headingY = -Infinity;
	const flush = () => {
		if (para.trim()) out.push(literal(para.trim()));
		para = '';
		prev = null;
	};

	pages.forEach((lines) => {
		lines.forEach((l) => {
			const level = levelOf(l);
			if (level) {
				// a heading of several lines (a long title wrapped) is one heading
				const last = out[out.length - 1];
				if (!para && last?.startsWith(`${'#'.repeat(level)} `) && headingY - l.y < l.size * 1.8 && headingY - l.y > 0) {
					out[out.length - 1] = `${last} ${l.text}`;
				} else {
					flush();
					out.push(`${'#'.repeat(level)} ${l.text}`);
				}
				headingY = l.y;
				return;
			}
			// a gap is measured only within a block (a page, or a column of one); an indent begins a paragraph anywhere
			const bigGap = prev !== null && prev.block === l.block && prev.y - l.y > l.size * 1.7;
			const indented = prev !== null && l.x - leftOf(l) > l.size * 0.8 && (prev.block !== l.block || prev.x - leftOf(prev) <= l.size * 0.8);
			// a sentence ended on a short line (at a page's or column's end too) is a paragraph's end
			if (para && (bigGap || indented || (lastEnds && prev && prev.width < maxWidth * 0.7))) flush();
			if (para) {
				// mend a word hyphenated at the line end; otherwise join with a space
				para = /[a-zà-ÿ]-$/.test(para) && /^[a-zà-ÿ]/.test(l.text) ? para.slice(0, -1) + l.text : `${para} ${l.text}`;
			} else para = l.text;
			lastEnds = /[.!?:;”"’')\]]$/.test(l.text);
			prev = l;
		});
	});
	flush();
	return out.join('\n');
}

/**
 * @param {ArrayBuffer | Uint8Array} data the PDF file
 * @param {{ maxPages?: number }} [options]
 * @returns {Promise<{ markdown: string, pages: number, info: { title?: string, author?: string } }>}
 * @throws {PdfError}
 */
export async function pdfToMarkdown(data, { maxPages = 2000 } = {}) {
	const { getDocumentProxy } = await import('unpdf');
	/** @type {any} */
	let pdf;
	try {
		// pdf.js takes ownership of the buffer it is given, so it gets a copy
		pdf = await getDocumentProxy(new Uint8Array(data instanceof Uint8Array ? data : new Uint8Array(data)).slice());
	} catch (e) {
		if (/** @type {any} */ (e)?.name === 'PasswordException') throw new PdfError('encrypted', 'That PDF is password-protected, so its text cannot be read.');
		throw new PdfError('damaged', 'That PDF could not be read; the file may be damaged.');
	}
	try {
		if (pdf.numPages > maxPages) throw new PdfError('too-long', `That PDF has ${pdf.numPages} pages, more than can be imported (${maxPages}).`);
		/** @type {Line[][]} */
		const pages = [];
		for (let n = 1; n <= pdf.numPages; n++) {
			const page = await pdf.getPage(n);
			pages.push(pageLines((await page.getTextContent()).items));
			page.cleanup();
		}
		const chars = pages.flat().reduce((n, l) => n + l.text.replace(/\s/g, '').length, 0);
		// a scan has no text layer; one with only a stray page number per page has less than a few letters a page
		if (chars < 40 || chars < pdf.numPages * 5)
			throw new PdfError('no-text', 'That PDF has no text layer in it (it is probably a scan), so there is no text to read. It would need OCR, which is not done.');
		const markdown = toMarkdown(withoutRunning(pages));
		const meta = await pdf.getMetadata().catch(() => null);
		const info = /** @type {any} */ (meta?.info) ?? {};
		return { markdown, pages: pdf.numPages, info: { title: info.Title || undefined, author: info.Author || undefined } };
	} catch (e) {
		if (e instanceof PdfError) throw e;
		throw new PdfError('damaged', 'That PDF could not be read; the file may be damaged.');
	} finally {
		await pdf.destroy?.();
	}
}
