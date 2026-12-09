/**
 * Foggy visibility, a setting an author may apply to any beadwork (`text.fog`):
 * - `none`: no fog
 * - `fog`: only the beads marked as initial are seen at first; every other bead is shrouded, as if it were not there.
 *   Once a reader has read a bead, the beads next to it (sharing a side) are unshrouded
 * - `heavy`: as fog, but a read bead unshrouds only the neighbors it has a linkage with
 * Which beads are unshrouded is worked out from a reader's visits and never stored. A shrouded bead is seen as nothing at
 * all, nor any linkage to it, and can't be visited. The beadwork's authors and editors see every bead.
 *
 * @typedef {'none' | 'fog' | 'heavy'} Fog
 */

import { adjacent } from '#lib/tiling.js';

export const FOGS = /** @type {const} */ (['none', 'fog', 'heavy']);
export const FOG_LABELS = /** @type {Record<Fog, string>} */ ({ none: 'None', fog: 'Fog', heavy: 'Heavy fog' });

/** @param {unknown} v @returns {v is Fog} */
export const isFog = (v) => FOGS.includes(/** @type {any} */ (v));

/**
 * The ids of the beads a reader sees through the fog: the initial ones, the ones they have read, and those unshrouded by
 * the ones they have read.
 * @param {import('#lib/tiling.js').Tessellation} tessellation
 * @param {Fog} fog
 * @param {{ id: string, q: number, r: number, initial: boolean }[]} beads
 * @param {{ a: string, b: string }[]} linkages
 * @param {Iterable<string>} visited
 * @returns {Set<string>}
 */
export function unshrouded(tessellation, fog, beads, linkages, visited) {
	if (fog === 'none') return new Set(beads.map((b) => b.id));
	const read = new Set(visited);
	const linked = new Set(linkages.flatMap((l) => [`${l.a}|${l.b}`, `${l.b}|${l.a}`]));
	const seen = new Set(beads.filter((b) => b.initial).map((b) => b.id));
	for (const from of beads) {
		if (!read.has(from.id)) continue;
		seen.add(from.id);
		for (const to of beads) {
			if (seen.has(to.id) || !adjacent(tessellation, from, to)) continue;
			if (fog === 'heavy' && !linked.has(`${from.id}|${to.id}`)) continue;
			seen.add(to.id);
		}
	}
	return seen;
}
