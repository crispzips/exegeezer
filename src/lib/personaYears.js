/**
 * The years a persona is known by: when it lived, flourished or reigned. A persona may have several ranges (an emperor has a
 * life and a reign), of different kinds or even the same kind. Only years are kept, never months or days.
 *
 * A year is four characters, each a digit or `?`: `0509`, `15??` (some year in the sixteenth century), `????` (not known);
 * a year before the common era has a leading minus: `-0551`. A range is its kind and two years, written `lived:0509..0555`,
 * and several are joined by commas: `lived:0509..0555,reigned:0552..0555`.
 */

export const YEAR_KINDS = /** @type {const} */ (['lived', 'flourished', 'reigned']);
/** @typedef {{ kind: 'lived' | 'flourished' | 'reigned', from: string, to: string }} YearRange */

/** the most ranges one persona keeps */
export const MAX_RANGES = 6;

const YEAR = /^-?[0-9?]{4}$/;

/** @param {unknown} year */
export const isYear = (year) => typeof year === 'string' && YEAR.test(year);

/** @param {unknown} range @returns {range is YearRange} */
export const isRange = (range) => !!range && typeof range === 'object' && YEAR_KINDS.includes(/** @type {any} */ (range).kind) && isYear(/** @type {any} */ (range).from) && isYear(/** @type {any} */ (range).to);

/**
 * A year from a number (a negative one is before the common era), as four characters. Null for 0 (there is none) or a number out of range.
 * @param {number} n @returns {string | null}
 */
export function yearOf(n) {
	if (!Number.isInteger(n) || n === 0 || Math.abs(n) > 9999) return null;
	return `${n < 0 ? '-' : ''}${String(Math.abs(n)).padStart(4, '0')}`;
}

/**
 * The ranges a text names, in order, dropping any that are not valid; at most `MAX_RANGES`, with a repeat counted once.
 * @param {unknown} value an array of ranges, or a string such as `lived:0509..0555,reigned:0552..0555`
 * @returns {YearRange[]}
 */
export function parseRanges(value) {
	/** @type {unknown[]} */
	let list = [];
	if (Array.isArray(value)) list = value;
	else if (typeof value === 'string') {
		list = value.split(',').map((part) => {
			const m = /^\s*([a-z]+):(-?[0-9?]{4})\.\.(-?[0-9?]{4})\s*$/.exec(part);
			return m ? { kind: m[1], from: m[2], to: m[3] } : null;
		});
	}
	/** @type {YearRange[]} */
	const out = [];
	for (const r of list) {
		if (!isRange(r)) continue;
		const range = { kind: r.kind, from: r.from, to: r.to };
		if (!out.some((o) => o.kind === range.kind && o.from === range.from && o.to === range.to)) out.push(range);
	}
	return out.slice(0, MAX_RANGES);
}

/** @param {YearRange[]} ranges the one string for them, in a fixed order, so equal sets are equal strings */
export function formatRanges(ranges) {
	return [...parseRanges(ranges)]
		.sort((a, b) => YEAR_KINDS.indexOf(a.kind) - YEAR_KINDS.indexOf(b.kind) || (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0))
		.map((r) => `${r.kind}:${r.from}..${r.to}`)
		.join(',');
}
