/**
 * What changed between two versions of a text's list of items, so that saving sends that and not the whole text. The
 * page works it out (`diffItems`) and the server applies it to the list it holds (`applyChanges`).
 */

/**
 * An item as `toItems` makes it.
 * @typedef {{ id: string, text: string, level: number, frontmatter?: boolean, backmatter?: boolean, sectionType?: string, characterId?: string, title?: string, description?: string, tags?: string[] }} Item
 */

/**
 * A stretch of a splice's new content: the id of an item the old list does not have, or `[from, count]`, a run of
 * items moved from those places in the old list. (A run costs the same however long it is, so moving a big section is
 * cheap.)
 * @typedef {string | [number, number]} Segment
 */

/**
 * - `put`: the items that are new or changed, whole.
 * - `splices`: `[start, removed, segments]`, in places of the old list, in order and not overlapping: at `start`,
 *   take out `removed` items and put in the segments. An item taken out and put nowhere is deleted.
 * - `count`: how many items the new list has.
 * @typedef {{ put: Item[], splices: [number, number, Segment[]][], count: number }} Changes
 */

const FIELDS = /** @type {const} */ (['id', 'text', 'level', 'frontmatter', 'backmatter', 'sectionType', 'characterId', 'title', 'description']);

/** @param {Item} a @param {Item} b */
const sameItem = (a, b) => FIELDS.every((field) => a[field] === b[field]) && (a.tags ?? []).join('\n') === (b.tags ?? []).join('\n');

/** Whether two lists hold the same items in the same order. @param {Item[]} a @param {Item[]} b */
export const sameItems = (a, b) => a.length === b.length && a.every((item, i) => sameItem(item, b[i]));

/**
 * The longest run of rising values (not necessarily side by side) among those that are there.
 * @param {(number | undefined)[]} values
 * @returns {Set<number>} the places in `values` of the ones in it
 */
function longestRising(values) {
	/** for each length, the place of the lowest value a run of that length can end on @type {number[]} */
	const ends = [];
	/** @type {number[]} */
	const before = new Array(values.length).fill(-1);
	values.forEach((value, i) => {
		if (value === undefined) return;
		let low = 0;
		let high = ends.length;
		while (low < high) {
			const mid = (low + high) >> 1;
			if (/** @type {number} */ (values[ends[mid]]) < value) low = mid + 1;
			else high = mid;
		}
		if (low) before[i] = ends[low - 1];
		ends[low] = i;
	});
	const run = new Set();
	for (let i = ends.at(-1) ?? -1; i >= 0; i = before[i]) run.add(i);
	return run;
}

/**
 * The changes that turn `base` into `next`.
 * @param {Item[]} base
 * @param {Item[]} next
 * @returns {Changes}
 */
export function diffItems(base, next) {
	const places = new Map(base.map((item, i) => [item.id, i]));
	/** where each item of `next` was in `base` */
	const was = next.map((item) => places.get(item.id));
	// the most items that are still in their old order stay where they are: only the others are moved
	const stay = longestRising(was);

	/** @type {Changes} */
	const changes = { put: [], splices: [], count: next.length };
	let done = 0; // the places of `base` dealt with
	/** @type {Segment[]} */
	let segments = [];
	/** close the gap before `end`, a place of `base` that stays @param {number} end */
	const splice = (end) => {
		if (end > done || segments.length) changes.splices.push([done, end - done, segments]);
		segments = [];
		done = end + 1;
	};
	next.forEach((item, i) => {
		const from = was[i];
		if (from === undefined || !sameItem(base[from], item)) changes.put.push(item);
		if (stay.has(i)) return splice(/** @type {number} */ (from));
		if (from === undefined) return void segments.push(item.id);
		const last = segments.at(-1);
		if (Array.isArray(last) && last[0] + last[1] === from) last[1]++;
		else segments.push([from, 1]);
	});
	splice(base.length);
	return changes;
}

/** @param {unknown} n @returns {n is number} */
const isPlace = (n) => Number.isInteger(n) && /** @type {number} */ (n) >= 0;

/**
 * The list `changes` turns `base` into. The changes may come from anyone, so they are checked as they are applied: no
 * item may be used twice, and everything sent must be used. The items themselves are the caller's to check.
 * @param {Item[]} base
 * @param {unknown} changes
 * @returns {Item[] | null} null when the changes do not fit `base`
 */
export function applyChanges(base, changes) {
	const { put, splices, count } = /** @type {Record<string, unknown>} */ (changes ?? {});
	if (!Array.isArray(put) || !Array.isArray(splices) || !isPlace(count)) return null;
	/** @type {Map<string, Item>} */
	const sent = new Map();
	for (const item of put) {
		if (!item || typeof item.id !== 'string' || sent.has(item.id)) return null;
		sent.set(item.id, item);
	}
	const places = new Map(base.map((item, i) => [item.id, i]));
	/** @type {Item[]} */
	const next = [];
	const used = new Set();
	const taken = new Set();
	/** @param {Item} item */
	const add = (item) => {
		if (used.has(item.id)) return false;
		used.add(item.id);
		const changed = sent.get(item.id);
		if (changed) taken.add(item.id);
		next.push(changed ?? item);
		return true;
	};
	/** copy the items of `base` from `from` up to `to` @param {number} from @param {number} to */
	const copy = (from, to) => {
		for (let i = from; i < to; i++) if (!add(base[i])) return false;
		return true;
	};
	let done = 0;
	for (const splice of splices) {
		if (!Array.isArray(splice)) return null;
		const [start, removed, segments] = splice;
		if (!isPlace(start) || !isPlace(removed) || !Array.isArray(segments)) return null;
		if (start < done || start + removed > base.length || !copy(done, start)) return null;
		for (const segment of segments) {
			if (typeof segment === 'string') {
				const item = sent.get(segment);
				if (!item || places.has(segment) || !add(item)) return null;
			} else {
				if (!Array.isArray(segment)) return null;
				const [from, length] = segment;
				if (!isPlace(from) || !isPlace(length) || !length || from + length > base.length) return null;
				if (!copy(from, from + length)) return null;
			}
		}
		done = start + removed;
	}
	if (!copy(done, base.length)) return null;
	return next.length === count && taken.size === sent.size ? next : null;
}
