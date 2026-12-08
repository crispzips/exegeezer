/**
 * Locked tiles of a beadwork. A bead is open, or locked, and a locked bead is either visible or hidden to a reader who
 * hasn't unlocked it:
 * - `open`: always there to be read
 * - `visible`: locked; the reader sees that a bead is there, and nothing of what it holds
 * - `hidden`: locked; the reader sees nothing there at all, nor any linkage to it
 * A locked bead's prerequisites are other beads of the same beadwork. It unlocks, for a reader, once that reader has
 * visited (read) all of them; a visit only counts for a bead that was unlocked for them when they made it. A locked bead
 * with no prerequisite never unlocks. The beadwork's authors and editors see every bead, locked or not. Unlocking is
 * worked out from the visits and never stored.
 *
 * @typedef {'open' | 'visible' | 'hidden'} Lock
 * @typedef {{ id: string, lock: Lock, requires: string[] }} Lockable
 */

export const LOCKS = /** @type {const} */ (['open', 'visible', 'hidden']);

/** @param {unknown} v @returns {v is Lock} */
export const isLock = (v) => LOCKS.includes(/** @type {any} */ (v));

/**
 * The ids of the beads a reader may read, given the ids they have visited.
 * @param {Lockable[]} beads @param {Iterable<string>} visited
 * @returns {Set<string>}
 */
export function unlockedFor(beads, visited) {
	const seen = new Set(visited);
	const by = new Map(beads.map((b) => [b.id, b]));
	/** @type {Map<string, boolean>} */
	const memo = new Map();
	/** @param {string} id @param {Set<string>} path */
	const open = (id, path) => {
		const b = by.get(id);
		if (!b) return false;
		if (b.lock === 'open') return true;
		if (memo.has(id)) return /** @type {boolean} */ (memo.get(id));
		// (a loop of prerequisites could never be entered)
		if (path.has(id)) return false;
		path.add(id);
		const ok = b.requires.length > 0 && b.requires.every((r) => seen.has(r) && open(r, path));
		path.delete(id);
		memo.set(id, ok);
		return ok;
	};
	return new Set(beads.filter((b) => open(b.id, new Set())).map((b) => b.id));
}

/**
 * Whether giving `bead` these prerequisites would make a bead need itself, directly or by a chain.
 * @param {Map<string, string[]>} requires every bead's prerequisites as they stand @param {string} bead @param {string[]} next
 */
export function wouldLoop(requires, bead, next) {
	const after = new Map(requires).set(bead, next);
	const stack = [...next];
	const seen = new Set();
	while (stack.length) {
		const id = /** @type {string} */ (stack.pop());
		if (id === bead) return true;
		if (seen.has(id)) continue;
		seen.add(id);
		stack.push(...(after.get(id) ?? []));
	}
	return false;
}
