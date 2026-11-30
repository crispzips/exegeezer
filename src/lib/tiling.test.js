import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TESSELLATIONS, adjacent, center, corners, neighbors, openPlaces, placeAt, shaved, sharedSide } from './tiling.js';

const PLACES = [];
for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) PLACES.push({ q, r });

test('each tessellation gives its number of neighbors, and neighborhood goes both ways', () => {
	for (const [t, n] of /** @type {const} */ ([['triadic', 3], ['tetradic', 4], ['hexadic', 6]])) {
		for (const p of PLACES) {
			const near = neighbors(t, p);
			assert.equal(near.length, n);
			for (const m of near) assert.ok(adjacent(t, m, p));
		}
	}
});

test('places are neighbors exactly when their tiles share a side', () => {
	for (const t of TESSELLATIONS) {
		for (const a of PLACES) {
			for (const b of PLACES) {
				if (a === b) continue;
				assert.equal(!!sharedSide(t, a, b), adjacent(t, a, b), `${t} ${a.q},${a.r} ${b.q},${b.r}`);
			}
		}
	}
});

test('a point is found in the tile that holds it', () => {
	for (const t of TESSELLATIONS) {
		for (const p of PLACES) {
			const middle = center(t, p);
			assert.deepEqual(placeAt(t, ...middle), p, `${t} middle ${p.q},${p.r}`);
			// and points near each corner
			for (const c of corners(t, p)) {
				assert.deepEqual(placeAt(t, c[0] + (middle[0] - c[0]) * 0.05, c[1] + (middle[1] - c[1]) * 0.05), p, `${t} corner ${p.q},${p.r}`);
			}
		}
	}
});

test('shaving the corners doubles their number', () => {
	for (const t of TESSELLATIONS) assert.equal(shaved(t, { q: 0, r: 0 }).length, corners(t, { q: 0, r: 0 }).length * 2);
});

test('the open places around beads are their empty neighbors, each once', () => {
	assert.equal(openPlaces('tetradic', [{ q: 0, r: 0 }, { q: 1, r: 0 }]).length, 6);
	assert.deepEqual(openPlaces('hexadic', []), []);
});
