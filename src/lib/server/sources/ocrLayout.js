/**
 * Paragraphs from the lines of OCRed book pages, by where the lines sit on the page. Used for Wellcome Collection, whose per-page
 * line files give each line's text and box (x, y, width, height in page pixels, y growing downward) but no paragraphs.
 *
 * Rules, in order: running heads, page numbers and lines that are not text (marginal specks, plates) are dropped; a line begins a
 * paragraph when it is indented past the page's left margin, when a larger gap than the usual line pitch lies above it, or when the
 * line before it was short and ended a sentence; a short line of capitals standing apart, or a line set clearly larger than the
 * body, is a heading; a paragraph running over a page's end carries on; a word hyphenated at a line's end is mended.
 */

import { parseContents } from './ocrContents.js';

/**
 * @typedef {{ text: string, x: number, y: number, w: number, h: number }} Line
 * @typedef {{ contentsPages?: number[], marks?: { page: number, label: string }[] }} Guide what the book itself says of its sections:
 *   the (0-based) pages of its printed contents, from which the outline is read and the headings of the text are found, and labelled
 *   stretches of pages (preface, index…) that begin at the page given
 */

/** @param {number[]} v @returns {number} the median, 0 for none */
const median = (v) => {
	if (!v.length) return 0;
	const s = [...v].sort((a, b) => a - b);
	return s[Math.floor(s.length / 2)];
};

/** @param {number[]} v @param {number} q @returns {number} the value at quantile q */
const quantile = (v, q) => {
	if (!v.length) return 0;
	const s = [...v].sort((a, b) => a - b);
	return s[Math.min(s.length - 1, Math.floor(s.length * q))];
};

/** @param {number[]} v @param {number} bucket @returns {number} the commonest value, to the nearest bucket */
const mode = (v, bucket) => {
	/** @type {Map<number, number[]>} */
	const groups = new Map();
	for (const n of v) {
		const k = Math.round(n / bucket);
		groups.set(k, [...(groups.get(k) ?? []), n]);
	}
	const top = [...groups.values()].sort((a, b) => b.length - a.length)[0];
	return top ? median(top) : 0;
};

/** @param {string} s a line, for comparing across pages: digits alike, case, spacing and non-letters ignored */
const shape = (s) =>
	s
		.replace(/\d+/g, '#')
		.replace(/[^a-z#]/gi, '')
		.toLowerCase();

const PAGE_NUMBER = /^[^a-z0-9]*(?:\d{1,4}|[ivxlc]{1,7})[^a-z0-9]*$/i;

/** @param {string} s */
const alnumShare = (s) => (s.match(/[a-z0-9]/gi)?.length ?? 0) / Math.max(1, s.length);

/** @param {string} s a heading or paragraph, with leading Markdown marks made literal */
const literal = (s) => (/^(#{1,6}\s|>|[-+*]\s|\d+[.)]\s)/.test(s) ? `\\${s}` : s);

/**
 * Lines worth reading: some letters, mostly letters and digits (a speck or a plate's marks is not), and sorted top to bottom.
 * @param {Line[]} lines
 */
function readable(lines) {
	return lines
		.map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() }))
		.filter((l) => /[a-z]{2}/i.test(l.text) && alnumShare(l.text) >= 0.6)
		.sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Drop running heads and feet (the first or last two lines of a page whose shape recurs on a third of the pages, at least three) and
 * bare page numbers at a page's edge.
 * @param {Line[][]} pages
 */
function withoutRunning(pages) {
	const EDGE = 2;
	/** @param {Line[]} p */
	const edges = (p) => new Set([...p.slice(0, EDGE), ...p.slice(-EDGE)]);
	/** @type {Map<string, Set<number>>} */
	const seen = new Map();
	pages.forEach((p, i) => {
		for (const l of edges(p)) {
			const k = shape(l.text);
			if (k.length < 3) continue;
			if (!seen.has(k)) seen.set(k, new Set());
			/** @type {Set<number>} */ (seen.get(k)).add(i);
		}
	});
	const need = Math.max(3, Math.ceil(pages.length / 3));
	const running = new Set([...seen].filter(([, on]) => on.size >= need).map(([k]) => k));
	return pages.map((p) => {
		const e = edges(p);
		return p.filter((l) => !(e.has(l) && (running.has(shape(l.text)) || PAGE_NUMBER.test(l.text))));
	});
}

/** @param {string} s @returns {string} letters only, lower case (OCR spacing and stops vary) */
const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, '');

/** @param {string} s @returns {Set<string>} */
const bigrams = (s) =>
	new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));

/** @param {string} a @param {string} b @returns {number} 0 to 1, how alike two normalised strings are (Dice, on letter pairs) */
function alike(a, b) {
	if (a === b) return 1;
	if (Math.min(a.length, b.length) < 8) return 0;
	const x = bigrams(a);
	const y = bigrams(b);
	let both = 0;
	for (const g of x) if (y.has(g)) both++;
	return (2 * both) / (x.size + y.size);
}

/** how far on (in pages) the next heading of the contents is looked for, once the first is found, when its page is not known */
const WINDOW = 60;
/** how far either side of the page the printed page number points to its heading is looked for */
const NEAR = 4;

/**
 * The readings of (scan page, printed page number) that agree with a neighbour (within ten scan pages) about how far the scan is
 * from the print count; a heading found for the wrong entry, or a number misread, would not.
 * @param {{ page: number, printed: number }[]} found
 */
function agreeing(found) {
	return found.filter((a) =>
		found.some(
			(b) =>
				b !== a &&
				Math.abs(b.page - a.page) <= 10 &&
				Math.abs(b.page - b.printed - (a.page - a.printed)) <= 2
		)
	);
}

/**
 * The scan page a printed page number most likely is on: the number plus how far the scan is from the print count, as it was at
 * the nearest numbered page (the count slips where plates and blanks are not numbered).
 * @param {{ page: number, printed: number }[]} numbers @param {number} printed @returns {number | null}
 */
export function scanPageOf(numbers, printed) {
	let best = null;
	for (const n of numbers)
		if (!best || Math.abs(n.printed - printed) < Math.abs(best.printed - printed)) best = n;
	return best ? printed + (best.page - best.printed) : null;
}
/** @param {string} t a heading as read from the page, tidied: stray marks before it, a page number or mark after it */
const tidy = (t) =>
	t
		.replace(/\s+/g, ' ')
		.replace(/^[^A-Za-z0-9(]+/, '')
		.replace(/[\s;:,'’"]*(?:\d{1,4})?[\s;:,'’"]*$/, (m) => (/[.]$/.test(m.trim()) ? m : ''))
		.trim();
/** a figure's caption is never a heading of the text */
const CAPTION = /^\W*(?:fig|plate)\b/i;
/** @param {string} t */
const allCaps = (t) => !/[a-z]/.test(t) && /[A-Z]/.test(t);
const ALIKE = 0.8;
/** the likeness wanted of a heading found away from where its page number points */
const ALIKE_FAR = 0.9;

/**
 * Find the contents' entries in the text, in order: each is the first line (or two lines together) after the last one found that is
 * alike enough, within WINDOW pages of it. Entries not found are left out.
 * @param {{ text: string, level: number, page?: number | null }[]} outline @param {Line[][]} pages @param {number} from the first page to look in
 * @returns {Map<Line, { level: number, text: string, also?: Line }>}
 */
function findHeadings(outline, pages, from) {
	/** @type {Map<Line, { level: number, text: string, also?: Line }>} */
	const found = new Map();
	let page = from;
	let at = 0;
	let anchored = false;
	// what is known of how the scan's pages count against the print's: each heading found for an entry with a page number gives
	// one reading, so the book's own count calibrates itself as the headings are found (the page numbers printed on the scanned pages
	// are too often missed by the OCR to use: on Gray's Anatomy a handful of 800)
	/** @type {{ page: number, printed: number }[]} */
	const samples = [];
	/** @type {{ page: number, printed: number }[]} */
	let known = agreeing(samples);
	let knownFor = samples.length;
	for (const entry of outline) {
		if (knownFor !== samples.length) {
			known = agreeing(samples);
			knownFor = samples.length;
		}
		const want = norm(entry.text);
		if (want.length < 4) continue;
		// the entry's own page number, when it has one and the text's pages can be told from it, points to its neighbourhood; failing
		// that (the number may be misread, the heading missing there) it is looked for anywhere on, but then only a close likeness will do
		const there = entry.page && known.length >= 3 ? scanPageOf(known, entry.page) : null;
		const wide = anchored ? Math.min(pages.length - 1, page + WINDOW) : pages.length - 1;
		const tries =
			there !== null
				? [
						{
							first: Math.max(page, there - NEAR),
							last: Math.min(pages.length - 1, there + NEAR),
							need: ALIKE,
							near: true
						},
						{ first: page, last: wide, need: ALIKE_FAR, near: false }
					]
				: [{ first: page, last: wide, need: ALIKE, near: false }];
		search: for (const { first, last, need, near } of tries) {
			for (let p = first; p <= last; p++) {
				const lines = pages[p];
				for (let i = p === page ? at : 0; i < lines.length; i++) {
					if (CAPTION.test(lines[i].text)) continue;
					const one = norm(lines[i].text);
					if (one.length > want.length * 1.4 + 6) continue;
					const two = lines[i + 1] ? norm(lines[i].text + lines[i + 1].text) : '';
					const pair =
						two &&
						two.length <= want.length * 1.4 + 6 &&
						alike(two, want) >= need &&
						alike(one, want) < need;
					if ((alike(one, want) >= need || pair) && /^[^a-z]*[A-Z0-9]/.test(lines[i].text.trim())) {
						found.set(lines[i], {
							level: entry.level,
							text: pair ? `${lines[i].text} ${lines[i + 1].text}` : lines[i].text,
							...(pair ? { also: lines[i + 1] } : {})
						});
						page = p;
						at = i + (pair ? 2 : 1);
						anchored = true;
						// a heading found where its page number said it would be calibrates the count; one found by a wide search does not
						if (entry.page && (near || there === null))
							samples.push({ page: p, printed: entry.page });
						break search;
					}
				}
			}
		}
	}
	return found;
}

/**
 * @param {Line[][]} rawPages the lines of each page, in page order
 * @param {Guide} [guide] what the book says of its sections: when it gives a printed contents, the headings are those entries
 *   found in the text, at the levels the contents give them (a figure's label that merely looks like a heading is not one)
 * @returns {string} Markdown: paragraphs and headings, blank-line separated
 */
export function linesToMarkdown(rawPages, guide = {}) {
	const pages = withoutRunning(rawPages.map(readable));
	const marks = guide.marks ?? [];
	const contents = (guide.contentsPages ?? []).filter((p) => p >= 0 && p < rawPages.length);
	const outline = contents.length ? parseContents(contents.map((p) => rawPages[p])) : [];
	const headings = outline.length ? findHeadings(outline, pages, Math.max(...contents) + 1) : null;
	// the levels used, closed up (a heading not found leaves no gap), under the labelled stretches (level 1) when there are any
	// (within one level of the contents, a heading in capitals stands above one in lower case, as in print)
	/** @param {{ level: number, text: string }} h */
	const rank = (h) => h.level * 2 + (allCaps(h.text) ? 0 : 1);
	const used = headings ? [...new Set([...headings.values()].map(rank))].sort((a, b) => a - b) : [];
	const base = marks.length ? 1 : 0;
	/** @type {Set<Line>} */
	const swallowed = new Set(
		[...(headings?.values() ?? [])].flatMap((h) => (h.also ? [h.also] : []))
	);
	const all = pages.flat();
	if (!all.length) return '';

	const bodyH = median(all.map((l) => l.h));
	/** @param {Line[]} p the usual distance between one line and the next on a page (a double-spaced page has twice another's) */
	const pitchOf = (p) =>
		median(
			p
				.slice(1)
				.map((l, i) => l.y - p[i].y)
				.filter((d) => d > 0 && d < bodyH * 4)
		) || bodyH;
	const bookPitch = median(pages.map(pitchOf).filter(Boolean)) || bodyH;
	// a full line's width: wide lines are most of the text
	const fullWidth = quantile(
		all.map((l) => l.w),
		0.85
	);

	/** @param {Line} l */
	const isLarge = (l) => l.h >= bodyH * 1.45 && l.text.length <= 70 && !/[,;]$/.test(l.text);
	/** @param {string} t */
	const isCaps = (t) =>
		t.length <= 70 &&
		(/\s/.test(t.trim()) || /[.:]$/.test(t.trim())) &&
		(t.match(/[a-z]/g)?.length ?? 0) === 0 &&
		(t.match(/[A-Z]/g)?.length ?? 0) >= 4;

	/** @type {string[]} */
	const out = [];
	let para = '';
	let paraOpen = false;
	let prev = /** @type {Line | null} */ (null);
	let lastHeading = /** @type {{ at: number, level: number, line: Line } | null} */ (null);
	const flush = () => {
		if (para.trim()) out.push(literal(para.trim()));
		para = '';
		prev = null;
		paraOpen = false;
	};

	pages.forEach((lines, pageNo) => {
		for (const m of marks.filter((m) => m.page === pageNo)) {
			flush();
			out.push(`# ${m.label}`);
			lastHeading = null;
		}
		if (!lines.length) return;
		// a page of too few lines to tell uses the book's pitch
		const pitch = lines.length >= 8 ? pitchOf(lines) : bookPitch;
		const margin =
			mode(
				lines.filter((l) => l.w > fullWidth * 0.6).map((l) => l.x),
				14
			) ||
			mode(
				lines.map((l) => l.x),
				14
			);
		// across a page's top, the line before is on the last page: only an unfinished sentence goes on
		const continues = paraOpen && prev && !/[.!?:”"’')\]]$/.test(prev.text);
		if (paraOpen && !continues) flush();
		let first = true;
		lines.forEach((l, i) => {
			const above = first ? null : prev;
			const below = lines[i + 1];
			const gapAbove = above ? l.y - above.y : Infinity;
			const gapBelow = below ? below.y - l.y : Infinity;
			const apart = gapAbove > pitch * 1.5 || gapBelow > pitch * 1.5;
			if (swallowed.has(l)) return;
			const guided = headings?.get(l);
			// with a printed contents the headings are its entries; without, they are judged by their look
			const kind = headings
				? guided
					? Math.min(6, base + used.indexOf(rank(guided)) + 1)
					: 0
				: isLarge(l)
					? 1 + base
					: isCaps(l.text) && apart
						? 2 + base
						: 0;
			if (kind) {
				if (guided) {
					flush();
					out.push(`${'#'.repeat(kind)} ${tidy(guided.text)}`);
					lastHeading = null;
					prev = null;
					first = false;
					return;
				}
				const joins =
					lastHeading &&
					lastHeading.level === kind &&
					!para &&
					out.length &&
					l.y - lastHeading.line.y < pitch * 1.8 &&
					l.y > lastHeading.line.y;
				if (joins) out[out.length - 1] += ` ${l.text}`;
				else {
					flush();
					out.push(`${'#'.repeat(kind)} ${l.text}`);
				}
				lastHeading = { at: out.length, level: kind, line: l };
				prev = null;
				first = false;
				return;
			}
			const indented = l.x - margin > bodyH * 0.7;
			const bigGap = above !== null && gapAbove > pitch * 1.6;
			const endedShort =
				above !== null && above.w < fullWidth * 0.8 && /[.!?:”"’')\]]$/.test(above.text);
			if (para && (indented || bigGap || endedShort)) flush();
			if (para)
				para =
					/[a-zà-ÿ]-$/.test(para) && /^[a-zà-ÿ]/.test(l.text)
						? para.slice(0, -1) + l.text
						: `${para} ${l.text}`;
			else para = l.text;
			paraOpen = true;
			prev = l;
			first = false;
		});
	});
	flush();
	return out.join('\n\n');
}
