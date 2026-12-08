import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PICK_ORDER, REGION_COLORS, regionColors, regionsByBead } from './regions.js';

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
