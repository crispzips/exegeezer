// Searching, filtering and sorting the profile's list of tags.
import { cleanTagName, matchForm } from './tagNames.js';

/**
 * A tag as listed: `textIds` are of texts other than commentaries, which are in `commentaryIds`.
 *
 * @typedef {{
 *   id: string,
 *   name: string,
 *   textIds: string[],
 *   commentaryIds: string[],
 *   personaIds: string[],
 *   characterIds: string[],
 *   sets: string[]
 * }} ListedTag
 */

/**
 * What the list is searched, filtered and sorted by. `scope` and `set` are '' for any; `measure` says which links `min`
 * and `max` count (null = no limit).
 *
 * @typedef {{
 *   query: string,
 *   scope: '' | 'global' | 'local',
 *   set: string,
 *   measure: 'all' | 'texts' | 'commentaries' | 'personae' | 'characters',
 *   min: number | null,
 *   max: number | null,
 *   sort: 'name' | 'texts' | 'commentaries' | 'personae' | 'characters' | 'scope' | 'set',
 *   down: boolean
 * }} TagView
 */

/** The whole list, by name. @returns {TagView} */
export const freshTagView = () => ({
	query: '',
	scope: '',
	set: '',
	measure: 'all',
	min: null,
	max: null,
	sort: 'name',
	down: false
});

const links = {
	all: (/** @type {ListedTag} */ t) =>
		t.textIds.length + t.commentaryIds.length + t.personaIds.length + t.characterIds.length,
	texts: (/** @type {ListedTag} */ t) => t.textIds.length,
	commentaries: (/** @type {ListedTag} */ t) => t.commentaryIds.length,
	personae: (/** @type {ListedTag} */ t) => t.personaIds.length,
	characters: (/** @type {ListedTag} */ t) => t.characterIds.length
};

const byName = (/** @type {ListedTag} */ a, /** @type {ListedTag} */ b) =>
	a.name.localeCompare(b.name);

/** how two tags compare in each column; a personal tag, having no set, comes after the sets */
const by = {
	name: byName,
	texts: (/** @type {ListedTag} */ a, /** @type {ListedTag} */ b) =>
		a.textIds.length - b.textIds.length,
	commentaries: (/** @type {ListedTag} */ a, /** @type {ListedTag} */ b) =>
		a.commentaryIds.length - b.commentaryIds.length,
	personae: (/** @type {ListedTag} */ a, /** @type {ListedTag} */ b) =>
		a.personaIds.length - b.personaIds.length,
	characters: (/** @type {ListedTag} */ a, /** @type {ListedTag} */ b) =>
		a.characterIds.length - b.characterIds.length,
	scope: (/** @type {ListedTag} */ a, /** @type {ListedTag} */ b) =>
		Number(!a.sets.length) - Number(!b.sets.length),
	set: (/** @type {ListedTag} */ a, /** @type {ListedTag} */ b) =>
		Number(!a.sets.length) - Number(!b.sets.length) ||
		a.sets.join(', ').localeCompare(b.sets.join(', '))
};

/** how many links a tag has, of the kind `measure` names @param {ListedTag} t @param {TagView['measure']} measure */
export const linkCount = (t, measure) => links[measure](t);

/**
 * The tags to list, in order. Tags alike in the column sorted by stay in order of name.
 * @param {ListedTag[]} tags
 * @param {TagView} view
 */
export function filterTags(tags, view) {
	// (names are searched as they are compared: see tagNames.js)
	const compared = (/** @type {string} */ name) => matchForm(cleanTagName(name));
	const query = compared(view.query);
	const found = tags.filter((t) => {
		const n = links[view.measure](t);
		return (
			(!query || compared(t.name).includes(query)) &&
			(!view.scope || (view.scope === 'global') === !!t.sets.length) &&
			(!view.set || t.sets.includes(view.set)) &&
			(view.min === null || n >= view.min) &&
			(view.max === null || n <= view.max)
		);
	});
	const way = view.down ? -1 : 1;
	return found.sort((a, b) => way * by[view.sort](a, b) || byName(a, b));
}
