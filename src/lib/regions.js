/**
 * A beadwork's regions: named, coloured groups of its beads. They needn't be contiguous and don't nest, but they
 * overlap: a bead may be in several, or in none.
 */
import { ACCENTS } from './utilities/sectionColor.js';

/** the colours a region can have: the theme's accents, as for sections (yellow is kept for front and back matter) */
export const REGION_COLORS = ACCENTS;

/** the order colours are picked in: neighbours in it are far apart in hue, so that the first regions are told apart
 * easily, also where their colours share a bead */
export const PICK_ORDER = ['orange', 'blue', 'magenta', 'green', 'violet', 'red', 'cyan'];

/** @param {unknown} v @returns {v is string} */
export const isRegionColor = (v) => REGION_COLORS.includes(/** @type {any} */ (v));

/**
 * The colour of each region: the one chosen for it, or else one picked for it, the accent least in use (counting every
 * chosen one, and those picked for the regions before it), the first of those in `PICK_ORDER`.
 * @param {{ id: string, color: string | null }[]} regions in order
 * @returns {Map<string, string>} region id -> accent name
 */
export function regionColors(regions) {
	const uses = new Map(REGION_COLORS.map((c) => [c, 0]));
	const used = (/** @type {string} */ c) => uses.set(c, /** @type {number} */ (uses.get(c)) + 1);
	for (const { color } of regions) if (isRegionColor(color)) used(color);
	return new Map(
		regions.map(({ id, color }) => {
			if (isRegionColor(color)) return [id, color];
			const next = PICK_ORDER.reduce((best, c) => (/** @type {number} */ (uses.get(c)) < /** @type {number} */ (uses.get(best)) ? c : best));
			used(next);
			return [id, next];
		})
	);
}

/**
 * The regions each bead is in, in the regions' order. A bead in none isn't listed.
 * @template {{ beads: string[] }} R
 * @param {R[]} regions @returns {Map<string, R[]>} bead id -> its regions
 */
export function regionsByBead(regions) {
	/** @type {Map<string, R[]>} */
	const map = new Map();
	for (const region of regions) {
		for (const id of region.beads) {
			const list = map.get(id);
			if (list) list.push(region);
			else map.set(id, [region]);
		}
	}
	return map;
}
