import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PICK_ORDER, REGION_COLORS, regionBoxes, regionColors, regionsByBead } from './regions.js';
import { TESSELLATIONS, bounds } from './tiling.js';

const of = (/** @type {(string | null)[]} */ ...colors) => [...regionColors(colors.map((color, i) => ({ id: String(i), color }))).values()];

test('yellow, which is front and back matter\'s, is no region colour', () => {
	assert.ok(!REGION_COLORS.includes('yellow'));
});

test('picked colours go round all the accents', () => {
	assert.deepEqual([...PICK_ORDER].sort(), [...REGION_COLORS].sort());
	const n = PICK_ORDER.length;
	assert.deepEqual(of(...Array(n + 2).fill(null)), [...PICK_ORDER, ...PICK_ORDER.slice(0, 2)]);
});

test('a chosen colour is kept, and none picked repeats it while another is unused', () => {
	assert.deepEqual(of(null, PICK_ORDER[0], null), [PICK_ORDER[1], PICK_ORDER[0], PICK_ORDER[2]]);
	assert.deepEqual(of('blue', 'blue'), ['blue', 'blue']);
});

test('a bead in several regions lists them in the regions\' order', () => {
	const regions = [{ id: 'a', beads: ['x', 'y'] }, { id: 'b', beads: ['y'] }];
	const by = regionsByBead(regions);
	assert.deepEqual(by.get('y')?.map((r) => r.id), ['a', 'b']);
	assert.deepEqual(by.get('x')?.map((r) => r.id), ['a']);
	assert.equal(by.get('z'), undefined);
});

test('a region\'s box holds all its beads\' tiles, however far apart', () => {
	const beads = [{ id: 'a', q: 0, r: 0 }, { id: 'b', q: 5, r: -3 }, { id: 'c', q: -2, r: 4 }];
	for (const t of TESSELLATIONS) {
		const [box, ...rest] = regionBoxes(t, [{ id: 'g', beads: ['a', 'b', 'c'] }, { id: 'empty', beads: [] }], beads);
		assert.equal(rest.length, 0);
		for (const p of beads) {
			const tile = bounds(t, p);
			assert.ok(box.x < tile.x && box.y < tile.y && box.x + box.width > tile.x + tile.width && box.y + box.height > tile.y + tile.height);
		}
	}
});

test('boxes of regions with the same or abutting beads keep their sides apart', () => {
	const beads = [{ id: 'a', q: 0, r: 0 }, { id: 'b', q: 1, r: 0 }, { id: 'c', q: 2, r: 0 }];
	for (const t of TESSELLATIONS) {
		const boxes = regionBoxes(t, [['a', 'b'], ['a', 'b'], ['b', 'c'], ['a']].map((m, i) => ({ id: String(i), beads: m })), beads);
		for (const side of /** @type {const} */ ([(b) => b.y, (b) => b.y + b.height])) {
			const at = boxes.map(side).sort((m, n) => m - n);
			for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > 9, `${t}: ${at}`);
		}
	}
});
