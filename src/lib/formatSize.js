/**
 * A count in short: millions as M, thousands as k, with one decimal below ten of either (and on millions).
 * @param {number} n
 * @returns {string}
 */
export function formatSize(n) {
	const short = (/** @type {number} */ x, /** @type {number} */ places) => String(Number(x.toFixed(places)));
	if (n >= 999_500) return `${short(n / 1e6, n < 99_950_000 ? 1 : 0)}M`;
	if (n >= 1000) return `${short(n / 1000, n < 9950 ? 1 : 0)}k`;
	return String(n);
}
