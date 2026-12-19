// Searching, filtering and sorting a list, as the admin page's tables do (the tags' list has its own: tagList.js).
import { cleanTagName, matchForm } from './tagNames.js';

/**
 * A filter on a list, one of three kinds:
 * - 'choice' (the default): picked from the values the rows have; a row may have several, and passes if any is the one;
 * - 'range': a smallest and a largest number;
 * - 'dates': a first and a last day, of a row's ISO time.
 *
 * `label` names it; `name` (choices only) words a value where the value itself won't do (an id, say); `searchable` (choices only) makes
 * the dropdown one that is searched by typing, for a long list of values.
 *
 * @template Row
 * @typedef {{ key: string, label: string } & (
 *   | { kind?: 'choice', value: (row: Row) => string | string[], name?: (value: string) => string, searchable?: boolean }
 *   | { kind: 'range', value: (row: Row) => number }
 *   | { kind: 'dates', value: (row: Row) => string }
 * )} Filter
 */

/**
 * A column that sorts the list: what rows are compared by, and whether a first click sorts downwards (as numbers and
 * dates do, to start with the most and the newest).
 *
 * @template Row
 * @typedef {{ by: (row: Row) => string | number, down?: boolean }} Sort
 */

/**
 * @template Row
 * @typedef {{
 *   search: (row: Row) => (string | null | undefined)[],
 *   sorts: Record<string, Sort<Row>>,
 *   filters: Filter<Row>[],
 *   initial?: { sort: string, down: boolean }
 * }} ListSpec
 * (`search`: the texts of a row that the search box looks in; `initial`: the sort in effect until a column is chosen)
 */

/**
 * What a list is searched, filtered and sorted by. `filters` holds what each filter is set to, by its key (a range's
 * or dates' two ends as `key.min` and `key.max`); '' or no entry is no limit. `sort` '' is the list's `initial` sort, or,
 * with none, the list as it came.
 *
 * @typedef {{ query: string, filters: Record<string, string>, sort: string, down: boolean, from?: string }} ListView
 * (`from`: the tab whose count was clicked to narrow the list, to go back to; '' or none otherwise)
 */

/** The whole list, as it came. @returns {ListView} */
export const freshView = () => ({ query: '', filters: {}, sort: '', down: false });

/**
 * The view of a list narrowed by clicking a count on another tab: only what it counted, in the order last sorted.
 * @param {ListView} view the list's view until now
 * @param {string} filter the filter's key
 * @param {string} value
 * @param {string} from the tab the count is on
 * @returns {ListView}
 */
export const narrowedTo = (view, filter, value, from) => ({ query: '', filters: { [filter]: value }, sort: view.sort, down: view.down, from });

/** whether anything narrows the list @param {ListView} view */
export const isNarrowed = (view) => !!view.query.trim() || Object.values(view.filters).some((v) => v !== '');

/** (names are searched as tag names are compared) */
const compared = (/** @type {string} */ text) => matchForm(cleanTagName(text));

/** the day (YYYY-MM-DD) a time falls on where the viewer is, as the list shows it */
export const dayOf = (/** @type {string} */ iso) => {
	const d = new Date(iso);
	const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

/**
 * @template Row
 * @param {Row} row
 * @param {Filter<Row>} filter
 * @param {ListView} view
 */
function passes(row, filter, view) {
	if (filter.kind === 'range' || filter.kind === 'dates') {
		const min = view.filters[`${filter.key}.min`] ?? '';
		const max = view.filters[`${filter.key}.max`] ?? '';
		if (min === '' && max === '') return true;
		if (filter.kind === 'range') {
			const n = filter.value(row);
			return (min === '' || n >= Number(min)) && (max === '' || n <= Number(max));
		}
		const day = dayOf(filter.value(row));
		return (min === '' || day >= min) && (max === '' || day <= max);
	}
	const picked = view.filters[filter.key] ?? '';
	if (picked === '') return true;
	const value = filter.value(row);
	return Array.isArray(value) ? value.includes(picked) : value === picked;
}

/** what a choice filter offers: each value the rows have, once, by name
 * @template Row
 * @param {Row[]} rows
 * @param {Extract<Filter<Row>, { kind?: 'choice' }>} filter */
export function choices(rows, filter) {
	const values = new Set(rows.flatMap((row) => filter.value(row)).filter((v) => v !== ''));
	return [...values]
		.map((value) => ({ value, name: filter.name?.(value) ?? value }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The column a list is sorted by, and which way.
 * @param {{ initial?: { sort: string, down: boolean } }} spec
 * @param {ListView} view
 */
export const sortOf = (spec, view) => (view.sort ? { sort: view.sort, down: view.down } : (spec.initial ?? { sort: '', down: false }));

/**
 * The rows to list, in order. Rows alike in the column sorted by stay as they came.
 * @template Row
 * @param {Row[]} rows
 * @param {ListSpec<Row>} spec
 * @param {ListView} view
 * @returns {Row[]}
 */
export function listed(rows, spec, view) {
	const query = compared(view.query);
	const found = rows.filter(
		(row) =>
			(!query || spec.search(row).some((text) => compared(text ?? '').includes(query))) &&
			spec.filters.every((filter) => passes(row, filter, view))
	);
	const { sort: column, down } = sortOf(spec, view);
	const sort = spec.sorts[column];
	if (!sort) return found;
	const way = down ? -1 : 1;
	return found.sort((a, b) => {
		const [x, y] = [sort.by(a), sort.by(b)];
		return way * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)));
	});
}

/**
 * The rows on one page of a list (all of them with no `size`).
 * @template Row
 * @param {Row[]} rows
 * @param {number} page counting from 0
 * @param {number} [size]
 */
export const pageRows = (rows, page, size) => (size ? rows.slice(page * size, (page + 1) * size) : rows);

/** a view's searching, filtering and sorting as one string, to tell a pager the list was set again @param {ListView} view */
export const viewKey = (view) => JSON.stringify([view.query, view.filters, view.sort, view.down]);

/**
 * Narrows a list to one datum of a row, as when its cell is clicked: a choice filter is set to the value; a range to that number; a dates filter
 * to the day a time falls on. Anything else the view had set stays.
 * @param {ListView} view
 * @param {{ filters: Filter<any>[] }} spec
 * @param {string} key the filter's key
 * @param {string | number} value
 */
export function filterBy(view, spec, key, value) {
	const filter = spec.filters.find((f) => f.key === key);
	if (!filter) return;
	if (filter.kind === 'range') {
		view.filters[`${key}.min`] = String(value);
		view.filters[`${key}.max`] = String(value);
	} else if (filter.kind === 'dates') {
		view.filters[`${key}.min`] = dayOf(String(value));
		view.filters[`${key}.max`] = dayOf(String(value));
	} else view.filters[key] = String(value);
}
