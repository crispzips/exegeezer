/**
 * The tessellations of a non-linear text (beadwork). Its beads are tiles, each at a place `(q, r)`:
 * - triadic: equilateral triangles in rows, pointing up where q + r is even and down where it is odd;
 * - tetradic: squares, q across and r down;
 * - hexadic: flat-topped hexagons on slanted axes, q across and r down.
 * Neighbors share a side. Tiles that meet only at a corner are not neighbors, and the corners are drawn shaved off.
 * A tile is labelled by its axes (see `axes`), which are worked out from its place and never stored.
 *
 * @typedef {'triadic' | 'tetradic' | 'hexadic'} Tessellation
 * @typedef {{ q: number, r: number }} Place
 * @typedef {[number, number]} Point
 */

export const TESSELLATIONS = /** @type {const} */ (['triadic', 'tetradic', 'hexadic']);

/** how far a place may be from the middle, either way */
export const REACH = 10_000;

/** @param {unknown} v @returns {v is Tessellation} */
export const isTessellation = (v) => TESSELLATIONS.includes(/** @type {any} */ (v));

/** @param {unknown} q @param {unknown} r */
export const isPlace = (q, r) => [q, r].every((n) => Number.isInteger(n) && Math.abs(/** @type {number} */ (n)) <= REACH);

/** @param {Place} p */
export const placeKey = (p) => `${p.q},${p.r}`;

/** whether a triadic tile points up @param {Place} p */
const pointsUp = (p) => (((p.q + p.r) % 2) + 2) % 2 === 0;

/**
 * The places that share a side with a place: three, four or six of them.
 * @param {Tessellation} t @param {Place} p @returns {Place[]}
 */
export function neighbors(t, { q, r }) {
	const steps =
		t === 'triadic'
			? [[-1, 0], [1, 0], [0, pointsUp({ q, r }) ? 1 : -1]]
			: t === 'tetradic'
				? [[-1, 0], [1, 0], [0, -1], [0, 1]]
				: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
	return steps.map(([dq, dr]) => ({ q: q + dq, r: r + dr }));
}

/** @param {Tessellation} t @param {Place} a @param {Place} b */
export const adjacent = (t, a, b) => neighbors(t, a).some((n) => n.q === b.q && n.r === b.r);

/**
 * A tile's axis label: a number for each direction the tessellation runs, all 0 for the middle tile.
 * - tetradic: [q, r]. Neighbors differ by 1 in one number.
 * - triadic: [a, b, c], which add to 0 on a tile pointing up and 1 on one pointing down. Neighbors differ by 1 in one
 *   number.
 * - hexadic: [a, b, c], which add to 0. Neighbors differ by 1 in two numbers, one up and one down.
 * @param {Tessellation} t @param {Place} p @returns {number[]}
 */
export function axes(t, p) {
	const { q, r } = p;
	if (t === 'tetradic') return [q, r];
	// (taken from 0, so that none comes out as -0)
	if (t === 'hexadic') return [q, r, 0 - q - r];
	const down = pointsUp(p) ? 0 : 1;
	return [(q - r + down) / 2, (down - q - r) / 2, r];
}

/** An axis label as it is written, e.g. "(1, 0, -1)". @param {Tessellation} t @param {Place} p */
export const axisLabel = (t, p) => `(${axes(t, p).join(', ')})`;

/** the length of a tile's side on the board, in the board's own units (sized so that each holds a like amount of text) */
export const SIDE = { triadic: 340, tetradic: 210, hexadic: 132 };
const ROOT3 = Math.sqrt(3);

/** A tile's corners, in order. @param {Tessellation} t @param {Place} p @returns {Point[]} */
export function corners(t, p) {
	const s = SIDE[t];
	const { q, r } = p;
	if (t === 'tetradic') return [[q * s, r * s], [(q + 1) * s, r * s], [(q + 1) * s, (r + 1) * s], [q * s, (r + 1) * s]];
	if (t === 'triadic') {
		const h = (s * ROOT3) / 2;
		const x = (q * s) / 2;
		const y = r * h;
		return pointsUp(p) ? [[x + s / 2, y], [x + s, y + h], [x, y + h]] : [[x, y], [x + s, y], [x + s / 2, y + h]];
	}
	const [cx, cy] = center(t, p);
	const half = (s * ROOT3) / 2;
	return [[cx + s, cy], [cx + s / 2, cy + half], [cx - s / 2, cy + half], [cx - s, cy], [cx - s / 2, cy - half], [cx + s / 2, cy - half]];
}

/** The middle of a tile. @param {Tessellation} t @param {Place} p @returns {Point} */
export function center(t, p) {
	const s = SIDE[t];
	if (t === 'hexadic') return [1.5 * s * p.q, ROOT3 * s * (p.r + p.q / 2)];
	const points = corners(t, p);
	return [points.reduce((sum, c) => sum + c[0], 0) / points.length, points.reduce((sum, c) => sum + c[1], 0) / points.length];
}

/** the share of each side shaved off at each end */
export const SHAVE = 0.17;

/**
 * A tile's outline with its corners shaved off, so that it plainly touches only along its sides. Each side is kept in
 * its middle part.
 * @param {Tessellation} t @param {Place} p @returns {Point[]}
 */
export function shaved(t, p) {
	const points = corners(t, p);
	return points.flatMap((v, i) => {
		const before = points[(i + points.length - 1) % points.length];
		const after = points[(i + 1) % points.length];
		const toward = (/** @type {Point} */ o) => /** @type {Point} */ ([v[0] + (o[0] - v[0]) * SHAVE, v[1] + (o[1] - v[1]) * SHAVE]);
		return [toward(before), toward(after)];
	});
}

/** The box around a tile. @param {Tessellation} t @param {Place} p */
export function bounds(t, p) {
	const points = corners(t, p);
	const xs = points.map((c) => c[0]);
	const ys = points.map((c) => c[1]);
	const x = Math.min(...xs);
	const y = Math.min(...ys);
	return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The box inside a tile that its words are set in. @param {Tessellation} t @param {Place} p */
export function textBox(t, p) {
	const { x, y, width, height } = bounds(t, p);
	if (t === 'tetradic') return inset(x, y, width, height, 0.09, 0.09);
	if (t === 'hexadic') return inset(x, y, width, height, 0.17, 0.12);
	// a triangle is widest at its flat side, so the words sit toward it
	const w = width * 0.48;
	const h = height * 0.46;
	return { x: x + (width - w) / 2, y: pointsUp(p) ? y + height * 0.96 - h : y + height * 0.04, width: w, height: h };
}

/** @param {number} x @param {number} y @param {number} width @param {number} height @param {number} across @param {number} down */
const inset = (x, y, width, height, across, down) => ({ x: x + width * across, y: y + height * down, width: width * (1 - 2 * across), height: height * (1 - 2 * down) });

/**
 * The side two neighboring places share: its two ends and its middle. Null when they share none.
 * @param {Tessellation} t @param {Place} a @param {Place} b
 */
export function sharedSide(t, a, b) {
	const other = corners(t, b);
	const ends = corners(t, a).filter((c) => other.some((d) => Math.hypot(c[0] - d[0], c[1] - d[1]) < 1e-6));
	if (ends.length !== 2) return null;
	return { ends: /** @type {[Point, Point]} */ (ends), middle: /** @type {Point} */ ([(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2]) };
}

/** The place whose tile holds a point of the board. @param {Tessellation} t @param {number} x @param {number} y @returns {Place} */
export function placeAt(t, x, y) {
	const s = SIDE[t];
	if (t === 'tetradic') return { q: Math.floor(x / s), r: Math.floor(y / s) };
	if (t === 'hexadic') {
		// round to the nearest hexagon's middle, in cube coordinates
		const fq = x / (1.5 * s);
		const fr = y / (ROOT3 * s) - fq / 2;
		const cube = [fq, fr, -fq - fr];
		const round = cube.map(Math.round);
		const off = cube.map((v, i) => Math.abs(v - round[i]));
		if (off[0] > off[1] && off[0] > off[2]) round[0] = -round[1] - round[2];
		else if (off[1] > off[2]) round[1] = -round[0] - round[2];
		return { q: round[0] + 0, r: round[1] + 0 };
	}
	const h = (s * ROOT3) / 2;
	const r = Math.floor(y / h);
	// the row is cut into half-side strips, each crossed by one slanted side
	const k = Math.floor(x / (s / 2));
	const across = x / (s / 2) - k;
	const down = y / h - r;
	// in an even strip (k + r even) the side runs from bottom left to top right, and the tile to its right points up
	const rising = (((k + r) % 2) + 2) % 2 === 0;
	const right = rising ? across > 1 - down : across > down;
	return { q: right ? k : k - 1, r };
}

/**
 * The empty places next to any of some places.
 * @param {Tessellation} t @param {Place[]} taken @returns {Place[]}
 */
export function openPlaces(t, taken) {
	const full = new Set(taken.map(placeKey));
	/** @type {Map<string, Place>} */
	const open = new Map();
	for (const p of taken) for (const n of neighbors(t, p)) if (!full.has(placeKey(n))) open.set(placeKey(n), n);
	return [...open.values()];
}

/**
 * Whether an empty place can take a new bead on a board with `beads` of them. The first goes in the middle; once there
 * is one, a bead may go anywhere, detached or not.
 * @param {number} beads @param {Place} p
 */
export const takesNewBead = (beads, p) => beads > 0 || (p.q === 0 && p.r === 0);
