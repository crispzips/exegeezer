import HEADINGS from './compendia-headings.json' with { type: 'json' };

/**
 * Seven of the great compendia (類書) in Kanripo are too large to import whole (6 to 26 MB of text each): 太平御覽, 册府元龜, 玉海,
 * 經濟類編, 御定淵鑑類函, 御定駢字類編, 御定分類字錦 and 御定子史精華 (and the 御定佩文韻府, which has its own catalogue, peiwen.js). Their
 * catalogue, `compendia-headings.json` (made by `scripts/compendia-catalogue.mjs`), lists each passage (a topic heading under its
 * 部, 門 or 類) with the chapter file, line and page where it begins; the passage is fetched from GitHub when asked for.
 *
 * A passage's id is `KR3k0012:101:10`: the text, the chapter file's number, the line the passage begins on.
 */

/** @typedef {{ book: string, bookTitle: string, file: number, line: number, page: string, size: number, part: string, heading: string, next: number | null }} Passage */

/** @type {Map<string, Passage>} */
const BY_ID = new Map();
/** @type {Passage[]} */
const ALL = [];
for (const [book, { title, parts, rows }] of Object.entries(HEADINGS)) {
	rows.forEach((row, i) => {
		const [file, line, page, size, part, heading] =
			/** @type {[number, number, string, number, number, string]} */ (row);
		const nextRow = rows[i + 1];
		const p = {
			book,
			bookTitle: title,
			file,
			line,
			page,
			size,
			part: parts[part],
			heading,
			next: nextRow && nextRow[0] === file ? /** @type {number} */ (nextRow[1]) : null
		};
		ALL.push(p);
		BY_ID.set(passageId(p), p);
	});
}

/** @param {{ book: string, file: number, line: number }} p */
export function passageId(p) {
	return `${p.book}:${String(p.file).padStart(3, '0')}:${p.line}`;
}

/** @param {string} id @returns {Passage | null} */
export const passageOf = (id) => BY_ID.get(id) ?? null;

/** @param {string} id @returns {boolean} whether this is the id of a compendium's passage (as opposed to a whole text) */
export const isPassageId = (id) => /^KR3k\d{4}:\d{3}:\d+$/.test(id);

/** the books that have a catalogue @param {string} book */
export const hasCatalogue = (book) => book in HEADINGS;

/** the chapter file of a passage @param {Passage} p */
export const fileOf = (p) => `${p.book}_${String(p.file).padStart(3, '0')}.txt`;

/**
 * The passages whose heading or section names the Chinese words asked for: the exact heading first, then headings holding them,
 * then every passage of a section of that name.
 * @param {string} q @param {number} limit @returns {Passage[]}
 */
export function passagesFor(q, limit) {
	const words = q.trim().split(/\s+/).filter(Boolean);
	if (!words.length || !words.every((w) => /^\p{Script=Han}+$/u.test(w))) return [];
	const w = words[0];
	const rank = (/** @type {Passage} */ p) => {
		const h = p.heading.replace(/\(.*$/, '').replace(/[一二三四五六七八九十百]+$/, '');
		return h === w
			? 0
			: p.heading.startsWith(w)
				? 1
				: p.heading.includes(w)
					? 2
					: p.part.includes(w)
						? 3
						: 9;
	};
	return ALL.filter((p) => words.every((x) => p.heading.includes(x) || p.part.includes(x)))
		.map((p) => ({ p, r: rank(p) }))
		.sort((a, b) => a.r - b.r)
		.slice(0, limit)
		.map((x) => x.p);
}

/**
 * A passage's lines out of its chapter file: from its heading to the next passage's (or the file's end). The line numbers are those of
 * the catalogue's copy of the file; if the repository has changed, the heading is looked for near them.
 * @param {string} raw a chapter file @param {Passage} p
 * @returns {string | null} the passage as mandoku text, or null if the file does not hold it
 */
export function blockOf(raw, p) {
	const lines = raw.split('\n');
	const text = (/** @type {number} */ i) =>
		(lines[i] ?? '')
			.replace(/¶$/, '')
			.replace(/^\u3000+/, '')
			.trim();
	const at = (/** @type {number} */ i) => {
		const t = text(i);
		return !!t && (p.heading.includes(t) || t.includes(p.heading));
	};
	let from = p.line;
	if (!at(from)) {
		// the repository has changed since the catalogue was made: look for the heading near where it was
		const near = lines.findIndex((_, i) => Math.abs(i - p.line) < 400 && at(i));
		if (near < 0) return null;
		from = near;
	}
	let to = lines.length;
	if (p.next !== null) {
		const shift = from - p.line;
		to = Math.min(lines.length, p.next + shift);
		if (to <= from) to = lines.length;
	}
	return lines.slice(from, to).join('\n');
}
