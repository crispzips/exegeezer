/** How the source list is sorted: by one of its sortable columns, up or down; null for its own order. */
/** @typedef {{ by: 'category' | 'size', up: boolean } | null} Sort */

/**
 * What pressing a column's sort button does: sorts by that column (categories from A, sizes from the largest), then the
 * other way round, then back to the list's own order.
 * @param {Sort} sort
 * @param {'category' | 'size'} by
 * @returns {Sort}
 */
export function nextSort(sort, by) {
	const first = by === 'category';
	if (sort?.by !== by) return { by, up: first };
	return sort.up === first ? { by, up: !first } : null;
}

/**
 * The rows as sorted; rows that tie keep their order. A source of unknown size is last either way.
 * @template {{ s: { size?: number }, g: { name: string } }} R
 * @param {R[]} rows
 * @param {Sort} sort
 * @returns {R[]}
 */
export function sortRows(rows, sort) {
	if (!sort) return rows;
	const turn = sort.up ? 1 : -1;
	if (sort.by === 'category') return rows.toSorted((a, b) => turn * a.g.name.localeCompare(b.g.name, 'en'));
	return rows.toSorted((a, b) => {
		if (a.s.size === undefined || b.s.size === undefined) return Number(a.s.size === undefined) - Number(b.s.size === undefined);
		return turn * (a.s.size - b.s.size);
	});
}
