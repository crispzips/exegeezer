import { yearsOf } from './eebo-rows.js';

/**
 * A result's years from a date as a source writes it ("1850", "1850-1900", "2021-03-04"), to spread into the result:
 * `{ ...datedAs(d.year) }`. Nothing where the date names no year.
 * @param {unknown} date
 * @returns {{ years?: [number, number] }}
 */
export function datedAs(date) {
	const y = yearsOf(String(date ?? ''));
	return y ? { years: [y.from, y.to] } : {};
}

/**
 * The results within a range of years: those whose years overlap it, and those with no years (not known, so not ruled out).
 * @param {{ years?: [number, number] }[]} results @param {number} [from] @param {number} [to]
 */
export function winnow(results, from, to) {
	if (from === undefined && to === undefined) return results;
	return results.filter((r) => !r.years || ((from === undefined || r.years[1] >= from) && (to === undefined || r.years[0] <= to)));
}

/**
 * A range of years as the first and last day of it, "2000-01-01" and "2005-12-31", for a source that searches by date.
 * A year that is not a plain year in 1 to 9999 is left open (null).
 * @param {number} [from] @param {number} [to]
 * @returns {{ from: string | null, to: string | null }}
 */
export function dayRange(from, to) {
	/** @param {number | undefined} y */
	const ok = (y) => (Number.isInteger(y) && /** @type {number} */ (y) >= 1 && /** @type {number} */ (y) <= 9999 ? String(y).padStart(4, '0') : null);
	const a = ok(from);
	const b = ok(to);
	return { from: a && `${a}-01-01`, to: b && `${b}-12-31` };
}
