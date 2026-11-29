/**
 * Counting how often something has been tried, to refuse it after too many. Counts are kept in this process's memory:
 * they start again when the server restarts, and each server of several would count on its own.
 */

/** @typedef {{ key: string, max: number, windowMs: number }} Rule at most `max` of `key` in each window */

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** past this many keys, the finished windows are dropped (and then the oldest, if that isn't enough) */
const MAX_KEYS = 50_000;

/** @type {Map<string, { count: number, resetAt: number }>} */
const counts = new Map();

function prune(now = Date.now()) {
	for (const [key, entry] of counts) if (entry.resetAt <= now) counts.delete(key);
	for (const key of counts.keys()) {
		if (counts.size < MAX_KEYS * 0.9) break;
		counts.delete(key);
	}
}

/**
 * Count one try against every rule, if none of them is used up. A refused try counts against none, so someone already
 * refused can't use up the allowance they share with others.
 * @param {Rule[]} rules
 * @returns {boolean} whether the try is allowed
 */
export function take(rules) {
	const now = Date.now();
	const live = (/** @type {string} */ key) => {
		const entry = counts.get(key);
		return entry && entry.resetAt > now ? entry : null;
	};
	if (rules.some((r) => (live(r.key)?.count ?? 0) >= r.max)) return false;
	if (counts.size >= MAX_KEYS) prune(now);
	for (const r of rules) {
		const entry = live(r.key);
		if (entry) entry.count++;
		else counts.set(r.key, { count: 1, resetAt: now + r.windowMs });
	}
	return true;
}

/**
 * Take back a try that turned out to be fine (a correct password).
 * @param {Rule[]} rules the ones it was counted against
 */
export function giveBack(rules) {
	for (const { key } of rules) {
		const entry = counts.get(key);
		if (entry && entry.count > 0) entry.count--;
	}
}

/**
 * What a client's address is counted as. An IPv6 user usually holds a whole /64, so that is what is counted.
 * @param {string} address
 */
export function clientKey(address) {
	if (!address.includes(':') || address.includes('.')) return address;
	const [head, tail] = address.split('%')[0].toLowerCase().split('::');
	const left = head ? head.split(':') : [];
	const right = tail ? tail.split(':') : [];
	const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
	return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}
