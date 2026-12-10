import { insertAt, sectionBlocks } from '#lib/utilities/editText.js';
import { BUNDLE_TYPE, isParatext, typeOf } from '#lib/utilities/sectionTypes.js';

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

/**
 * A section that holds loose paragraphs: a header of the type "paragraph bundle".
 * @template {Item} T
 * @param {number} level
 * @returns {T}
 */
function bundleHeader(level) {
	return /** @type {T} */ ({ id: crypto.randomUUID(), originalIndex: 0, text: `${'#'.repeat(level)} Paragraph bundle`, level, sectionType: BUNDLE_TYPE });
}

/**
 * Dangling paragraphs (those before the first header, or all of them in a text with no headers) put inside a paragraph
 * bundle, at the shallowest level the text has. The list comes back unchanged when none are dangling.
 * @template {Item} T
 * @param {T[]} list
 * @returns {T[]}
 */
export function bundleDangling(list) {
	if (!list.length || (list[0].level ?? 0) > 0) return list;
	const levels = list.filter((p) => (p.level ?? 0) > 0).map((p) => /** @type {number} */ (p.level));
	return /** @type {T[]} */ ([bundleHeader(levels.length ? Math.min(...levels) : 1), ...list].map((p, i) => ({ ...p, originalIndex: i })));
}

/** Paragraph bundles with nothing in them taken out. @template {Item} T @param {T[]} list @returns {T[]} */
function withoutEmptyBundles(list) {
	return list.filter((p, i) => {
		if (p.sectionType !== BUNDLE_TYPE || (p.level ?? 0) === 0) return true;
		const next = list[i + 1];
		return !!next && !((next.level ?? 0) > 0 && (next.level ?? 0) <= (p.level ?? 0));
	});
}

/**
 * A new section, titled "New section", holding the given paragraphs (in the order of the text), at the place of the first of them.
 *  - Dangling paragraphs are first put in a paragraph bundle, so every paragraph is inside some section.
 *  - Made from paragraphs of a paragraph bundle, the new section is taken out of it: it takes the bundle's level, the
 *    paragraphs before it stay in the bundle, and those after it (not chosen) go into a bundle of their own after it.
 *  - Made from paragraphs of any other section, it goes inside that section, one level down; the paragraphs not chosen that
 *    followed the first one go into a paragraph bundle after it, so it does not absorb them.
 * Chosen paragraphs from elsewhere are brought in; a bundle left empty goes.
 *
 * @template {Item} T
 * @param {T[]} list
 * @param {string[]} ids paragraphs (headers among them are ignored)
 * @returns {{ list: T[], id: string } | null} null when none of them is a paragraph
 */
export function addSectionAround(list, ids) {
	const chosen = new Set(ids);
	if (!list.some((p) => chosen.has(p.id) && (p.level ?? 0) === 0)) return null;
	const all = bundleDangling(list);
	const moving = all.filter((p) => chosen.has(p.id) && (p.level ?? 0) === 0);
	const first = all.findIndex((p) => p.id === moving[0].id);
	let parent = first - 1;
	while ((all[parent].level ?? 0) === 0) parent--;
	const inBundle = all[parent].sectionType === BUNDLE_TYPE;
	const level = inBundle ? /** @type {number} */ (all[parent].level) : Math.min(6, /** @type {number} */ (all[parent].level) + 1);
	let runEnd = first;
	while (runEnd < all.length && (all[runEnd].level ?? 0) === 0) runEnd++;
	const gone = new Set(moving.map((p) => p.id));
	const before = all.slice(0, first).filter((p) => !gone.has(p.id));
	const left = all.slice(first, runEnd).filter((p) => !gone.has(p.id));
	const rest = all.slice(runEnd).filter((p) => !gone.has(p.id));
	const id = crypto.randomUUID();
	const item = /** @type {T} */ ({ id, originalIndex: 0, text: `${'#'.repeat(level)} New section`, level });
	const next = withoutEmptyBundles([...before, item, ...moving, ...(left.length ? [bundleHeader(level), ...left] : []), ...rest]);
	return { list: /** @type {T[]} */ (next.map((p, i) => ({ ...p, originalIndex: i }))), id };
}

/**
 * A new section, titled "New section", holding the given sections (with their contents, in the order of the text) where the
 * first of them is. It takes that section's level; each section held goes one level below it, its own sections following.
 *
 * @template {Item} T
 * @param {T[]} list
 * @param {string[]} ids sections' headers (a section inside another one named goes with it)
 * @returns {{ list: T[], id: string } | null} null when none of them is a section
 */
export function addSectionAroundSections(list, ids) {
	const blocks = sectionBlocks(/** @type {any[]} */ (list), ids);
	if (!blocks.length) return null;
	const level = blocks[0][0].level ?? 1;
	const id = crypto.randomUUID();
	const item = /** @type {T} */ ({ id, originalIndex: 0, text: `${'#'.repeat(level)} New section`, level });
	const held = blocks.flatMap((block) => {
		const delta = level + 1 - (block[0].level ?? 1);
		return block.map((p) => {
			const lv = p.level ?? 0;
			if (lv === 0) return p;
			const to = Math.max(1, Math.min(6, lv + delta));
			return { ...p, level: to, text: p.text.replace(/^#{1,6}/, '#'.repeat(to)) };
		});
	});
	const gone = new Set(blocks.flat().map((p) => p.id));
	const at = list.findIndex((p) => p.id === blocks[0][0].id);
	const before = list.slice(0, at);
	const after = list.slice(at).filter((p) => !gone.has(p.id));
	return { list: /** @type {T[]} */ ([...before, item, ...held, ...after].map((p, i) => ({ ...p, originalIndex: i }))), id };
}

/**
 * Make a new section the way the map asks for it: inside `parentId`, around `ids` (paragraphs), around `sectionIds`
 * (sections), or at the top level / in the front or back matter.
 * @template {Item} T
 * @param {T[]} list
 * @param {{ where?: 'front' | 'back' | 'text', parentId?: string | null, ids?: string[], sectionIds?: string[] }} make
 * @returns {{ list: T[], id: string } | null}
 */
export function newSection(list, { where = 'text', parentId = null, ids, sectionIds }) {
	if (sectionIds) return addSectionAroundSections(list, sectionIds);
	if (ids) return addSectionAround(list, ids);
	return addSection(list, where, parentId);
}

/**
 * A section given the details the new-section form asks for: its title (its header's text), its type (when it may have
 * one), and its essence and tags (kept with the header in memory; they are not saved with the text yet).
 * @template {Item & { tags?: string[] }} T
 * @param {T[]} list
 * @param {string} id the section's header
 * @param {{ title?: string, type?: string | null, essence?: string, tags?: string[] }} details
 * @returns {T[]}
 */
export function withSectionDetails(list, id, { title = '', type = null, essence = '', tags = [] }) {
	const name = title.replace(/\s+/g, ' ').trim();
	let next = list.map((p) => {
		if (p.id !== id) return p;
		const level = p.level ?? 1;
		return { ...p, text: `${'#'.repeat(level)} ${name || 'New section'}`, ...(essence.trim() ? { description: essence.trim() } : {}), ...(tags.length ? { tags } : {}) };
	});
	if (type) next = setSectionType(next, id, type);
	return next;
}
