/**
 * Cheap, source-agnostic mending of machine-read (OCR) text. It needs no network and no model, and it changes only what it is
 * fairly sure of. Three passes:
 *
 *  1. character clean-up: ligature characters, the long s, soft hyphens, space before a comma or full stop;
 *  2. a short table of misreadings that old type makes again and again ("tlie" for "the");
 *  3. the book's own vocabulary: a word that occurs once or twice, and is a typical OCR confusion away from a word the book uses many
 *     times, is taken for a misreading of it ("Yertebea" beside a hundred "vertebra"). Where a `known` word list is given, any word on
 *     it is left alone, which is what keeps real rare words ("torn" beside "Tom") safe; without one the thresholds are stricter.
 *
 * Only runs of letters are touched, so Markdown marks, numbers and spacing stay as they were. Case is carried over (AETICULATIONS →
 * ARTICULATIONS, Yertebea → Vertebra).
 */

/** @typedef {{ from: string, to: string, count: number }} Change */

/** characters that OCR returns as one glyph for several letters */
const GLYPHS = /** @type {Record<string, string>} */ ({
	ﬀ: 'ff',
	ﬁ: 'fi',
	ﬂ: 'fl',
	ﬃ: 'ffi',
	ﬄ: 'ffl',
	ﬅ: 'st',
	ﬆ: 'st',
	ſ: 's'
});

/** misreadings that need no counting; whole words, lower case */
const TABLE = /** @type {Record<string, string>} */ ({
	tlie: 'the',
	tbe: 'the',
	tlic: 'the',
	tliat: 'that',
	tbat: 'that',
	tliis: 'this',
	tliese: 'these',
	tliose: 'those',
	tliey: 'they',
	tlieir: 'their',
	tliem: 'them',
	tlien: 'then',
	tliere: 'there',
	tliough: 'though',
	tlirough: 'through',
	wliich: 'which',
	wlien: 'when',
	wliere: 'where',
	wliile: 'while',
	wlietlier: 'whether',
	wlio: 'who',
	wliom: 'whom',
	wliose: 'whose',
	wliole: 'whole',
	witli: 'with',
	wliat: 'what',
	bnt: 'but',
	liave: 'have',
	liis: 'his',
	liad: 'had'
});

/** two-letter-for-one confusions, either way: OCR splits "h" into "li", joins "rn" into "m" */
const STRONG = [
	['li', 'h'],
	['rn', 'm'],
	['ii', 'u'],
	['vv', 'w'],
	['cl', 'd']
];

/** single letters that look alike; they only find candidates, which then have to pass the stricter counts */
const SKELETON = (() => {
	/** @type {Record<string, string>} */
	const map = {};
	for (const group of ['ecoar', 'li1jt', 'un', 'hb', 'vy', 'fs'])
		for (const ch of group) map[ch] = group[0];
	return map;
})();

/** the word with each confusable letter and pair replaced by its class: words OCR may mistake for each other share one */
const skeleton = (/** @type {string} */ w) => {
	let s = w;
	for (const [a, b] of STRONG) s = s.replaceAll(a, b);
	return [...s].map((c) => SKELETON[c] ?? c).join('');
};

/** whether `c` is `w` with one strong pair swapped, either way, at any one place */
function oneSwap(/** @type {string} */ w, /** @type {string} */ c) {
	for (const [a, b] of STRONG)
		for (const [x, y] of [
			[a, b],
			[b, a]
		])
			for (let i = w.indexOf(x); i >= 0; i = w.indexOf(x, i + 1))
				if (w.slice(0, i) + y + w.slice(i + x.length) === c) return true;
	return false;
}

/** plain edit distance, stopping once it passes `max` */
function distance(/** @type {string} */ a, /** @type {string} */ b, max = 2) {
	if (Math.abs(a.length - b.length) > max) return max + 1;
	let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		let low = i;
		for (let j = 1; j <= b.length; j++) {
			const v = Math.min(
				prev[j] + 1,
				row[j - 1] + 1,
				prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
			);
			row.push(v);
			if (v < low) low = v;
		}
		if (low > max) return max + 1;
		prev = row;
	}
	return prev[b.length];
}

/** @param {string} word @param {string} like the word whose case is copied */
function withCase(word, like) {
	if (like.length > 1 && like === like.toUpperCase()) return word.toUpperCase();
	if (like[0] === like[0].toUpperCase() && like[0] !== like[0].toLowerCase())
		return word[0].toUpperCase() + word.slice(1);
	return word;
}

/** whether a dictionary has the word, or the word less a common ending (word lists often hold only the base forms) */
function isKnown(/** @type {Set<string> | null} */ known, /** @type {string} */ w) {
	if (!known) return false;
	if (known.has(w)) return true;
	for (const [end, put] of [
		['s', ''],
		['es', ''],
		['ed', ''],
		['ed', 'e'],
		['d', ''],
		['ing', ''],
		['ing', 'e'],
		['er', ''],
		['ers', ''],
		['ly', ''],
		['ies', 'y'],
		['ied', 'y']
	])
		if (w.length > end.length + 2 && w.endsWith(end) && known.has(w.slice(0, -end.length) + put))
			return true;
	return false;
}

const WORD = /\p{L}+/gu;

/**
 * @param {string} text
 * @param {{ known?: Set<string> | null }} [options] known: lower-case words that are real (a dictionary); such words are never changed
 * @returns {{ text: string, changes: Change[] }}
 */
export function correctOcr(text, { known = null } = {}) {
	/** @type {Map<string, Change>} */
	const log = new Map();
	/** @param {string} from @param {string} to */
	const note = (from, to) => {
		const key = `${from}→${to}`;
		const c = log.get(key);
		if (c) c.count++;
		else log.set(key, { from, to, count: 1 });
	};

	// 1. characters
	let out = text
		.replace(/[ﬀ-ﬆſ]/g, (c) => GLYPHS[c])
		.replace(/­/g, '')
		.replace(/[ \t]+([,.])(?=\s|$)/g, '$1');

	// 2. the table
	out = out.replace(WORD, (w) => {
		const to = TABLE[w.toLowerCase()];
		if (!to) return w;
		note(w, withCase(to, w));
		return withCase(to, w);
	});

	// 3. the book's own vocabulary; twice, since a mended word may itself still be a step off (wbicli → whicli → which)
	for (let pass = 0; pass < 2; pass++) {
		/** @type {Map<string, number>} */
		const freq = new Map();
		for (const w of out.match(WORD) ?? []) {
			const k = w.toLowerCase();
			freq.set(k, (freq.get(k) ?? 0) + 1);
		}
		/** @type {Map<string, string[]>} frequent words by skeleton */
		const bySkeleton = new Map();
		for (const [w, n] of freq) {
			if (n < 3 || w.length < 3) continue;
			const s = skeleton(w);
			const list = bySkeleton.get(s);
			if (list) list.push(w);
			else bySkeleton.set(s, [w]);
		}

		/** @type {Map<string, string>} */
		const mend = new Map();
		for (const [w, n] of freq) {
			if (n > 8 || w.length < 4 || isKnown(known, w)) continue;
			// with a dictionary, a rare word is only mended if the dictionary says it is not a word
			const strict = known ? 1 : 2;
			/** @type {{ word: string, n: number }[]} */
			const found = [];
			for (const c of bySkeleton.get(skeleton(w)) ?? []) {
				if (c === w) continue;
				const cn = /** @type {number} */ (freq.get(c));
				const d = distance(w, c);
				const strong = oneSwap(w, c);
				const ok = strong
					? cn >= 3 && cn >= 5 * n * strict
					: d <= 1
						? n === 1 && w.length >= 5 && cn >= 30 && cn >= 30 * strict
						: d === 2 && n === 1 && w.length >= 7 && cn >= 40 && cn >= 50 * strict;
				if (ok) found.push({ word: c, n: cn });
			}
			found.sort((a, b) => b.n - a.n);
			if (found.length && (found.length === 1 || found[0].n >= 2 * found[1].n))
				mend.set(w, found[0].word);
		}
		if (mend.size)
			out = out.replace(WORD, (w) => {
				const to = mend.get(w.toLowerCase());
				if (!to) return w;
				const fixed = withCase(to, w);
				note(w, fixed);
				return fixed;
			});
		if (!mend.size) break;
	}

	return { text: out, changes: [...log.values()].sort((a, b) => b.count - a.count) };
}
