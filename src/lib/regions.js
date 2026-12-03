/**
 * A beadwork's regions: named, coloured groups of its beads. They needn't be contiguous and don't nest, but they
 * overlap: a bead may be in several, or in none.
 */
import { ACCENTS } from './utilities/sectionColor.js';
import { bounds } from './tiling.js';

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

/** how far a region's box stands out from its tiles, in the board's units, and how much further for each step needed to
 * keep its sides off another box's */
const BOX_PAD = 14;
const BOX_STEP = 10;

/** @typedef {{ left: number, top: number, right: number, bottom: number }} Sides */

/** whether a side of one box would be drawn along, or all but along, a side of the other @param {Sides} a @param {Sides} b */
function sidesMeet(a, b) {
	const close = (/** @type {number[]} */ one, /** @type {number[]} */ other) => one.some((v) => other.some((w) => Math.abs(v - w) < BOX_STEP - 0.5));
	// upright sides can only run together where the boxes share some height, and level ones where they share some width
	return (
		(a.top < b.bottom && b.top < a.bottom && close([a.left, a.right], [b.left, b.right])) ||
		(a.left < b.right && b.left < a.right && close([a.top, a.bottom], [b.top, b.bottom]))
	);
}

/**
 * The box drawn round each region on the board: upright, holding all the tiles of its beads (and whatever lies between
 * them), a little out from them, and further out where it takes that to keep its sides apart from an earlier region's. A
 * region with no beads has none.
 * @param {import('./tiling.js').Tessellation} t
 * @param {{ id: string, beads: string[] }[]} regions in order
 * @param {{ id: string, q: number, r: number }[]} beads
 * @returns {{ id: string, x: number, y: number, width: number, height: number }[]}
 */
export function regionBoxes(t, regions, beads) {
	const at = new Map(beads.map((b) => [b.id, b]));
	/** @type {Sides[]} */
	const placed = [];
	return regions.flatMap(({ id, beads: members }) => {
		const tiles = members.flatMap((m) => at.get(m) ?? []).map((p) => bounds(t, p));
		if (!tiles.length) return [];
		const left = Math.min(...tiles.map((b) => b.x));
		const top = Math.min(...tiles.map((b) => b.y));
		const right = Math.max(...tiles.map((b) => b.x + b.width));
		const bottom = Math.max(...tiles.map((b) => b.y + b.height));
		let pad = BOX_PAD - BOX_STEP;
		/** @type {Sides} */
		let box;
		do {
			pad += BOX_STEP;
			box = { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad };
		} while (placed.some((other) => sidesMeet(box, other)));
		placed.push(box);
		return [{ id, x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top }];
	});
}
