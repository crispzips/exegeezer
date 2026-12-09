import test from 'node:test';
import assert from 'node:assert/strict';
import { unshrouded } from './fog.js';

// on a tetradic (square) board: a at (0,0), b at (1,0), c at (2,0), d at (0,1)
const bead = (id, q, r, initial = false) => ({ id, q, r, initial });
const beads = [bead('a', 0, 0, true), bead('b', 1, 0), bead('c', 2, 0), bead('d', 0, 1)];
const sorted = (s) => [...s].sort();

test('no fog shows everything', () => {
	assert.deepEqual(sorted(unshrouded('tetradic', 'none', beads, [], [])), ['a', 'b', 'c', 'd']);
});

test('fog shows the initial beads, and the neighbors of what has been read', () => {
	assert.deepEqual(sorted(unshrouded('tetradic', 'fog', beads, [], [])), ['a']);
	assert.deepEqual(sorted(unshrouded('tetradic', 'fog', beads, [], ['a'])), ['a', 'b', 'd']);
	assert.deepEqual(sorted(unshrouded('tetradic', 'fog', beads, [], ['a', 'b'])), ['a', 'b', 'c', 'd']);
});

test('heavy fog follows only linkages', () => {
	const links = [{ a: 'a', b: 'b' }];
	assert.deepEqual(sorted(unshrouded('tetradic', 'heavy', beads, links, ['a'])), ['a', 'b']);
	assert.deepEqual(sorted(unshrouded('tetradic', 'heavy', beads, [], ['a'])), ['a']);
	// a linkage works either way round
	assert.deepEqual(sorted(unshrouded('tetradic', 'heavy', beads, links, ['b'])), ['a', 'b']);
});

test('with no initial bead, nothing is seen until something is read', () => {
	assert.equal(unshrouded('tetradic', 'fog', beads.map((b) => ({ ...b, initial: false })), [], []).size, 0);
});
