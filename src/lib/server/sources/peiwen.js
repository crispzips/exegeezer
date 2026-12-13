import HEADWORDS from './peiwen-headwords.json' with { type: 'json' };

/**
 * 御定佩文韻府 (Kanripo KR3k0059), the 1711 rhyming dictionary of phrases, is not stored whole (22 million characters). Its catalogue,
 * `peiwen-headwords.json` (made by `scripts/peiwen-catalogue.mjs`), lists the 9,854 headwords (the book files each phrase under its last
 * character, in rhymes) with the chapter file and page where its block begins; a block is fetched from GitHub when asked for.
 *
 * A passage's id is `KR3k0059:東`.
 */

export const ID = 'KR3k0059';
/** @typedef {{ char: string, file: number, page: string, size: number, tone: string, rhyme: string, volume: string, next: string | null }} Headword */

/** @type {Headword[]} */
const ENTRIES = HEADWORDS.map(([char, file, page, size, tone, rhyme, volume], i, all) => ({
	char,
	file,
	page,
	size,
	tone,
	rhyme,
	volume,
	// the headword that follows in the same file, where this block ends (none: it runs to the end of the file)
	next: all[i + 1] && all[i + 1][1] === file ? all[i + 1][0] : null
}));
/** @type {Map<string, Headword[]>} a character can head a block in more than one rhyme */
const BY_CHAR = new Map();
for (const e of ENTRIES) BY_CHAR.set(e.char, [...(BY_CHAR.get(e.char) ?? []), e]);

/** `KR3k0059:東`, `KR3k0059:東:2` (the second of a character that heads more than one block) */
const PASSAGE = /^KR3k0059:(\p{Script=Han})(?::(\d+))?$/u;

/** @param {string} id @returns {Headword | null} */
export function passageOf(id) {
	const m = PASSAGE.exec(id);
	if (!m) return null;
	return BY_CHAR.get(m[1])?.[(Number(m[2] ?? 1) || 1) - 1] ?? null;
}

/** @param {Headword} h */
export const passageId = (h) => {
	const same = BY_CHAR.get(h.char) ?? [];
	const n = same.indexOf(h) + 1;
	return `${ID}:${h.char}${same.length > 1 ? `:${n}` : ''}`;
};

/**
 * The headwords a search names: a phrase is filed under its last character, so 河東 finds 東.
 * @param {string} q @returns {Headword[]}
 */
export function headwordsFor(q) {
	const chars = [...q.trim()];
	if (!chars.length || chars.length > 8 || !chars.every((c) => /\p{Script=Han}/u.test(c)))
		return [];
	return BY_CHAR.get(chars[chars.length - 1]) ?? [];
}

/** the zero-padded chapter file of a headword @param {Headword} h */
export const fileOf = (h) => `${ID}_${String(h.file).padStart(3, '0')}.txt`;

/**
 * A block's lines out of its chapter file: from the headword's own line to the next headword's (or the file's end).
 * @param {string} raw a chapter file @param {Headword} h
 * @returns {string | null} the block as mandoku text, or null if the file does not hold it
 */
export function blockOf(raw, h) {
	const lines = raw.split('\n');
	const opens = (/** @type {string} */ l, /** @type {string} */ c) =>
		l.startsWith(`${c}(`) && /^\([^)]{0,14}?(切|音|同|讀|叶)/.test(l.slice(c.length));
	const from = lines.findIndex((l) => opens(l, h.char));
	if (from < 0) return null;
	let to = lines.length;
	if (h.next) {
		const n = lines.findIndex((l, i) => i > from && opens(l, /** @type {string} */ (h.next)));
		if (n > from) to = n;
	}
	return lines.slice(from, to).join('\n');
}
