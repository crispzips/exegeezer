import { insertAt } from '#lib/utilities/editText.js';
import { isParatext, typeOf } from '#lib/utilities/sectionTypes.js';

/**
 * Giving sections a type, and making new sections. Front matter and back matter are groups of sections (top-level
 * sections flagged `frontmatter` / `backmatter`); a type is not tied to either. The types for front and back matter can
 * go to any section that is inside one of them (the flagged section itself or anything within it); the text types go to
 * any section.
 *
 * @typedef {{ id: string, text: string, level?: number, originalIndex?: number, frontmatter?: boolean, backmatter?: boolean, sectionType?: string }} Item
 */

/** @param {Item} p */
const flagged = (p) => p.frontmatter === true || p.backmatter === true;

/**
 * Whether a section is inside front or back matter: it is a flagged section, or inside one.
 * @param {Item[]} list
 * @param {string} id a section's header
 */
export function inMatter(list, id) {
	const i = list.findIndex((p) => p.id === id && (p.level ?? 0) > 0);
	if (i < 0) return false;
	let level = /** @type {number} */ (list[i].level);
	if (flagged(list[i])) return true;
	for (let j = i - 1; j >= 0 && level > 1; j--) {
		const l = list[j].level ?? 0;
		if (l > 0 && l < level) {
			if (flagged(list[j])) return true;
			level = l;
		}
	}
	return false;
}

/** Whether the section is inside no other. @param {Item[]} list @param {string} id */
export function isTopLevel(list, id) {
	const i = list.findIndex((p) => p.id === id && (p.level ?? 0) > 0);
	if (i < 0) return false;
	const level = /** @type {number} */ (list[i].level);
	return !list.slice(0, i).some((p) => (p.level ?? 0) > 0 && (p.level ?? 0) < level);
}

/**
 * The section given a type (or none, with null). A type for front and back matter goes only to a section inside front or
 * back matter. The list comes back unchanged when the type cannot be given or the section already has it.
 * @template {Item} T
 * @param {T[]} list
 * @param {string} id the section's header
 * @param {string | null} slug
 * @returns {T[]}
 */
export function setSectionType(list, id, slug) {
	const i = list.findIndex((p) => p.id === id && (p.level ?? 0) > 0);
	if (i < 0) return list;
	if (slug !== null && !typeOf(slug)) return list;
	if (isParatext(slug) && !inMatter(list, id)) return list;
	if ((list[i].sectionType ?? null) === slug) return list;
	const next = { ...list[i], sectionType: slug ?? undefined };
	if (!slug) delete next.sectionType;
	return list.map((p, k) => (k === i ? /** @type {T} */ (next) : p));
}

/** The index just past a section and everything in it. @param {Item[]} list @param {number} i */
function endOf(list, i) {
	const level = list[i].level ?? 0;
	let end = i + 1;
	while (end < list.length && ((list[end].level ?? 0) === 0 || (list[end].level ?? 0) > level)) end++;
	return end;
}

/**
 * The front and back matter types taken off a section and everything inside it: for when it leaves front or back matter.
 * @template {Item} T
 * @param {T[]} list
 * @param {string} id a section's header
 * @returns {T[]}
 */
export function clearMatterTypes(list, id) {
	const i = list.findIndex((p) => p.id === id && (p.level ?? 0) > 0);
	if (i < 0) return list;
	const end = endOf(list, i);
	if (!list.slice(i, end).some((p) => isParatext(p.sectionType))) return list;
	return list.map((p, k) => {
		if (k < i || k >= end || !isParatext(p.sectionType)) return p;
		const next = { ...p };
		delete next.sectionType;
		return next;
	});
}

/**
 * A new, empty section, titled "New section" (its title is its header's text, whatever its type).
 *  - `front`: front matter, after the front matter there already is (or first in the text);
 *  - `back`: back matter, last;
 *  - `text`: inside `parentId`, at its end, when that section is given; otherwise at the top level, after the text and
 *    before any back matter.
 * Top-level sections take the shallowest header level the text has.
 *
 * @template {Item} T
 * @param {T[]} list
 * @param {'front' | 'back' | 'text'} where
 * @param {string | null} [parentId]
 * @returns {{ list: T[], id: string }}
 */
export function addSection(list, where, parentId = null) {
	const levels = list.filter((p) => (p.level ?? 0) > 0).map((p) => /** @type {number} */ (p.level));
	const top = levels.length ? Math.min(...levels) : 1;
	const parent = where === 'text' && parentId ? list.findIndex((p) => p.id === parentId && (p.level ?? 0) > 0) : -1;
	const level = parent >= 0 ? Math.min(6, /** @type {number} */ (list[parent].level) + 1) : top;
	const id = crypto.randomUUID();
	const item = /** @type {T} */ ({ id, originalIndex: 0, text: `${'#'.repeat(level)} New section`, level, frontmatter: where === 'front', backmatter: where === 'back' });

	/** the top-level headers (their places) */
	const tops = list.map((_, k) => k).filter((k) => (list[k].level ?? 0) === top && isTopLevel(list, list[k].id));
	let at;
	if (parent >= 0) at = endOf(list, parent);
	else if (where === 'front') {
		const lastFront = tops.filter((k) => list[k].frontmatter).at(-1);
		at = lastFront === undefined ? 0 : endOf(list, lastFront);
	} else if (where === 'back') at = list.length;
	else at = tops.find((k) => list[k].backmatter) ?? list.length;
	return { list: /** @type {T[]} */ (insertAt(/** @type {any[]} */ (list), at, [item])), id };
}
