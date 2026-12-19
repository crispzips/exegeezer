/**
 * An estimated range of years in short: "1473–1800", "1990–now", "800 BC–600" (the space before BC is a narrow no-break space) (a negative year is before the common era; null is the present).
 * @param {[number, number | null]} years
 * @returns {string}
 */
export function formatYears([from, to]) {
	/** @param {number} y */
	const year = (y) => (y < 0 ? `${-y}\u202fBC` : String(y));
	return `${year(from)}–${to === null ? 'now' : year(to)}`;
}
