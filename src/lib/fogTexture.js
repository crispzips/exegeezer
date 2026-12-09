/**
 * Textures for the fog over a foggy beadwork (fog.js): small tileable clouds of fractal (fBm) value noise, baked once onto a
 * canvas. Laid over each other at different sizes, greys and speeds they make a fog that looks deep. The technique is the
 * usual one for clouds and fog without images: several octaves of smooth noise, the lattice wrapped so that the tile's edges
 * meet (see MDN's feTurbulence page, and tutorials such as CSS-Tricks' "Drawing Realistic Clouds with SVG and CSS"), baked
 * to a tile rather than computed live by an SVG filter, so that drifting it costs nothing.
 */

/** @param {number} seed a small seeded random number generator (mulberry32) */
function random(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const smooth = (/** @type {number} */ t) => t * t * (3 - 2 * t);

/**
 * A tile of fog, as a PNG data URL: one colour, with an alpha that is the noise.
 * @param {{ size?: number, cells?: number, octaves?: number, seed?: number, color: [number, number, number], strength?: number, gamma?: number }} o
 * `cells`: the lattice across the tile at its coarsest (the larger, the finer the fog); `strength`: the highest alpha, 0 to 1;
 * `gamma`: above 1 thins the fog into patches, below 1 thickens it
 * @returns {string}
 */
export function fogTile({ size = 256, cells = 3, octaves = 5, seed = 1, color, strength = 1, gamma = 1.5 }) {
	const rand = random(seed);
	const grids = Array.from({ length: octaves }, (_, o) => {
		const n = cells * 2 ** o;
		return { n, values: Float32Array.from({ length: n * n }, rand) };
	});
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
	const image = ctx.createImageData(size, size);
	let total = 0;
	for (let o = 0; o < octaves; o++) total += 0.55 ** o;
	for (let py = 0; py < size; py++) {
		for (let px = 0; px < size; px++) {
			let v = 0;
			for (let o = 0; o < octaves; o++) {
				const { n, values } = grids[o];
				const fx = (px / size) * n;
				const fy = (py / size) * n;
				const ix = Math.floor(fx);
				const iy = Math.floor(fy);
				const tx = smooth(fx - ix);
				const ty = smooth(fy - iy);
				// (the lattice wraps, so the tile's right meets its left and its bottom its top)
				const x1 = (ix + 1) % n;
				const y1 = (iy + 1) % n;
				const top = values[iy * n + ix] * (1 - tx) + values[iy * n + x1] * tx;
				const bottom = values[y1 * n + ix] * (1 - tx) + values[y1 * n + x1] * tx;
				v += (top * (1 - ty) + bottom * ty) * 0.55 ** o;
			}
			const i = (py * size + px) * 4;
			image.data[i] = color[0];
			image.data[i + 1] = color[1];
			image.data[i + 2] = color[2];
			image.data[i + 3] = Math.round(255 * strength * (v / total) ** gamma);
		}
	}
	ctx.putImageData(image, 0, 0);
	return canvas.toDataURL('image/png');
}

/**
 * The layers of fog, farthest first: each a tile, the size it is shown at, and how it drifts (px per second, and how far it
 * follows the board when that is panned, 0 to 1).
 */
export const FOG_LAYERS = [
	{ tile: { cells: 2, octaves: 5, seed: 11, color: /** @type {[number, number, number]} */ ([112, 119, 126]), strength: 0.75, gamma: 1.3 }, size: 1450, drift: [6, 1.5], follow: 0.15 },
	{ tile: { cells: 3, octaves: 4, seed: 23, color: /** @type {[number, number, number]} */ ([170, 176, 181]), strength: 0.8, gamma: 1.45 }, size: 1050, drift: [-9, 2], follow: 0.3 },
	{ tile: { cells: 3, octaves: 4, seed: 37, color: /** @type {[number, number, number]} */ ([214, 218, 221]), strength: 0.85, gamma: 1.6 }, size: 750, drift: [14, -3], follow: 0.5 },
	{ tile: { cells: 4, octaves: 3, seed: 53, color: /** @type {[number, number, number]} */ ([238, 240, 242]), strength: 0.6, gamma: 1.85 }, size: 500, drift: [-20, 4], follow: 0.75 }
];

/** the grey under all the layers: nothing shows through it */
export const FOG_BASE = '#9aa1a6';
