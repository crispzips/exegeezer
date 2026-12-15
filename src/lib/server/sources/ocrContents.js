/**
 * A book's printed table of contents, read from the lines of its contents pages (see ocrLayout.js for the line shape), as an
 * outline: each entry's title and depth. The contents pages are the book's own statement of its sections, so they guide where
 * the headings of the text are (ocrLayout.js `linesToMarkdown`'s `guide`).
 *
 * What a contents page looks like once OCRed: entries with their page numbers after a run of dots (or the numbers alone in a
 * column of their own), indented the deeper they are; centred lines with no number are the group headings ("Osteology.", "The
 * Skull."); a long title wraps onto a second, more indented line; one or two columns to a page.
 */

/** @typedef {import('./ocrLayout.js').Line} Line */

/** @param {number[]} v @param {number} bucket @returns {number} the commonest value, to the nearest bucket */
const mode = (v, bucket) => {
	/** @type {Map<number, number[]>} */
	const groups = new Map();
	for (const n of v)
		groups.set(Math.round(n / bucket), [...(groups.get(Math.round(n / bucket)) ?? []), n]);
	const top = [...groups.values()].sort((a, b) => b.length - a.length)[0];
	return top ? top.sort((a, b) => a - b)[Math.floor(top.length / 2)] : 0;
};

/** a run of dots or points leading to a page number, or such a run alone */
const LEADER = /(?:\s*[.·•]\s*){3,}$|(?:\s[.·•]){2,}\s*\d{0,4}$/;
/** a page number after the title (OCR may turn 1 into l or I, 0 into O: only digits are trusted) */
const NUMBER = /\s+[.·•\s]*\d{1,4}\s*$/;
/** @param {string} s */
const hasNumber = (s) => LEADER.test(s) || NUMBER.test(s);
/** @param {string} s the title without its leader dots and number */
const bare = (s) =>
	s
		.replace(LEADER, '')
		.replace(NUMBER, '')
		.replace(/^[^A-Za-z]+/, '')
		.replace(/\s*[.·•]\s*$/, '.')
		.replace(/\s+/g, ' ')
		.trim();

/**
 * @param {Line[][]} pages the raw lines of the contents pages, in reading order, each page's lines as the OCR gave them
 * @returns {{ text: string, level: number, page: number | null }[]} the outline: level 1 is the outermost, as many levels as the book's contents show;
 *   page is the page number the contents prints for the entry (null if none could be read)
 */
export function parseContents(pages) {
	const width = Math.max(1, ...pages.flat().map((l) => l.x + l.w));
	/** @type {{ text: string, kind: 'heading' | 'entry', depth: number, h: number, page: number | null }[]} */
	const rows = [];
	for (const page of pages) {
		// a column's left margin: the commonest start among its lines
		const left = page.filter((l) => l.x < width * 0.5 && !/^\W*\d+\W*$/.test(l.text));
		const right = page.filter(
			(l) => l.x >= width * 0.5 && l.x < width * 0.8 && !/^\W*\d+\W*$/.test(l.text)
		);
		const margins = [
			left.length
				? mode(
						left.map((l) => l.x),
						20
					)
				: null,
			right.length >= 5
				? mode(
						right.map((l) => l.x),
						20
					)
				: null
		];
		/**
		 * The page number printed for an entry: after its dots at the line's end, or else in a column of numbers of its own,
		 * level with it and to its right (as on a two-column contents page).
		 * @param {Line} l @returns {number | null}
		 */
		const pageOf = (l) => {
			const raw = l.text.replace(/\s+/g, ' ').trim();
			const own = /(\d{1,4})\W*$/.exec(raw);
			if (own && hasNumber(raw)) return +own[1];
			let best = null;
			let gap = 21;
			for (const m of page) {
				const d = /^\W*(\d{1,4})\W*$/.exec(m.text);
				if (!d || m === l || m.x < l.x + l.w * 0.5) continue;
				if (Math.abs(m.y - l.y) < gap) {
					gap = Math.abs(m.y - l.y);
					best = +d[1];
				}
			}
			return best;
		};
		/** the title of a long entry that wraps onto a second line: its first line's text, held until the second comes */
		let held = '';
		let heldX = 0;
		for (const l of page) {
			const raw = l.text.replace(/\s+/g, ' ').trim();
			if (!/[A-Za-z]{2}/.test(raw) || /^(?:pa[gceo][eb]|(?:table of )?contents)\W*$/i.test(raw))
				continue;
			const margin = l.x >= width * 0.5 && margins[1] !== null ? margins[1] : (margins[0] ?? l.x);
			const numbered = hasNumber(raw);
			const text = bare(raw);
			if (text.length < 2) continue;
			// a title cut at a connecting word, or a hyphen, goes on in the next line
			if (held && (numbered || /^[a-z]/.test(text) || l.x - heldX > 25)) {
				rows.push({
					text: `${held} ${text}`,
					kind: 'entry',
					depth: Math.max(0, Math.round((heldX - margin) / 90)),
					h: l.w / Math.max(1, l.text.length),
					page: pageOf(l)
				});
				held = '';
				continue;
			}
			if (held) {
				rows.push({
					text: held,
					kind: 'entry',
					depth: Math.max(0, Math.round((heldX - margin) / 90)),
					h: l.w / Math.max(1, l.text.length),
					page: null
				});
				held = '';
			}
			const dx = l.x - margin;
			// a centred line with no number, ending in a full stop, heads a group of entries
			if (!numbered && /\S\.$/.test(raw) && dx > 60)
				rows.push({
					text,
					kind: 'heading',
					depth: 0,
					h: l.w / Math.max(1, l.text.length),
					page: null
				});
			else if (
				!numbered &&
				/(?:\b(?:of|the|and|in|to|with|on|for|by|a|an|or|from)|-)$/i.test(text)
			) {
				held = text;
				heldX = l.x;
			} else
				rows.push({
					text,
					kind: 'entry',
					depth: Math.max(0, Math.round(dx / 90)),
					h: l.w / Math.max(1, l.text.length),
					page: pageOf(l)
				});
		}
		if (held) rows.push({ text: held, kind: 'entry', depth: 0, h: 0, page: null });
	}
	if (!rows.length) return [];
	// group headings rank by the size of their type (the width of a character), the largest outermost; type sizes within 12% of
	// one another are one size. Entries sit under them, deeper by their indent.
	const widths = rows
		.filter((r) => r.kind === 'heading')
		.map((r) => r.h)
		.sort((a, b) => b - a);
	/** @type {number[]} */
	const sizes = [];
	for (const w of widths) if (!sizes.length || w < sizes[sizes.length - 1] * 0.88) sizes.push(w);
	/** @param {number} w @returns {number} the index of the size class of a width */
	const sizeIndex = (w) =>
		Math.max(
			0,
			sizes.findLastIndex((s) => w <= s * 1.12)
		);
	const entryDepths = [
		...new Set(rows.filter((r) => r.kind === 'entry').map((r) => Math.min(r.depth, 3)))
	].sort((a, b) => a - b);
	// few levels, since the contents' indents and type sizes are too uneven to trust finely: group headings in at most two sizes,
	// then entries, shallow or deep
	return rows.map((r) => ({
		text: r.text,
		page: r.page,
		level:
			r.kind === 'heading'
				? Math.min(sizeIndex(r.h), 1) + 1
				: 3 + Math.min(entryDepths.indexOf(Math.min(r.depth, 3)), 1)
	}));
}
