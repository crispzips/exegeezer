/** How the source list is sorted: by one of its sortable columns, up or down; null for its own order. */
/** @typedef {{ by: 'category' | 'years' | 'size', up: boolean } | null} Sort */

/**
 * What pressing a column's sort button does: sorts by that column (categories from A, years from the earliest, sizes from the largest), then the
 * other way round, then back to the list's own order.
 * @param {Sort} sort
 * @param {'category' | 'years' | 'size'} by
 * @returns {Sort}
 */
export function nextSort(sort, by) {
	const first = by !== 'size';
	if (sort?.by !== by) return { by, up: first };
	return sort.up === first ? { by, up: !first } : null;
}

/**
 * The rows as sorted; rows that tie keep their order. A source of unknown size (or years) is last either way.
 * @template {{ s: { size?: number, years?: [number, number | null] }, g: { name: string } }} R
 * @param {R[]} rows
 * @param {Sort} sort
 * @returns {R[]}
 */
export function sortRows(rows, sort) {
	if (!sort) return rows;
	const turn = sort.up ? 1 : -1;
	if (sort.by === 'category') return rows.toSorted((a, b) => turn * a.g.name.localeCompare(b.g.name, 'en'));
	if (sort.by === 'years') {
		return rows.toSorted((a, b) => {
			if (!a.s.years || !b.s.years) return Number(!a.s.years) - Number(!b.s.years);
			return turn * (a.s.years[0] - b.s.years[0] || (a.s.years[1] ?? Infinity) - (b.s.years[1] ?? Infinity));
		});
	}
	return rows.toSorted((a, b) => {
		if (a.s.size === undefined || b.s.size === undefined) return Number(a.s.size === undefined) - Number(b.s.size === undefined);
		return turn * (a.s.size - b.s.size);
	});
}
