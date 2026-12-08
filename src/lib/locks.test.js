import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLock, unlockedFor, wouldLoop } from './locks.js';

/** @param {string} id @returns {import('./locks.js').Lockable} */
const open = (id) => ({ id, lock: 'open', requires: [] });
/** @param {string} id @param {string[]} requires @param {import('./locks.js').Lock} [lock] @returns {import('./locks.js').Lockable} */
const locked = (id, requires, lock = 'visible') => ({ id, lock, requires });

test('open beads are always unlocked; locked ones wait for every prerequisite', () => {
	const beads = [open('a'), open('b'), locked('c', ['a', 'b'])];
	assert.deepEqual([...unlockedFor(beads, [])].sort(), ['a', 'b']);
	assert.deepEqual([...unlockedFor(beads, ['a'])].sort(), ['a', 'b']);
	assert.deepEqual([...unlockedFor(beads, ['a', 'b'])].sort(), ['a', 'b', 'c']);
});

test('a chain unlocks in order, and a visit to a still-locked bead does not count', () => {
	const beads = [open('a'), locked('b', ['a']), locked('c', ['b'], 'hidden')];
	assert.deepEqual([...unlockedFor(beads, ['b', 'c'])], ['a']);
	assert.deepEqual([...unlockedFor(beads, ['a'])].sort(), ['a', 'b']);
	assert.deepEqual([...unlockedFor(beads, ['a', 'b'])].sort(), ['a', 'b', 'c']);
});

test('a locked bead with no prerequisite never unlocks; a loop never opens', () => {
	assert.equal(unlockedFor([locked('a', [])], ['a']).size, 0);
	assert.equal(unlockedFor([locked('a', ['b']), locked('b', ['a'])], ['a', 'b']).size, 0);
});

test('wouldLoop sees a bead needing itself, directly or by a chain', () => {
	const requires = new Map([['b', ['a']], ['c', ['b']]]);
	assert.equal(wouldLoop(requires, 'a', ['a']), true);
	assert.equal(wouldLoop(requires, 'a', ['c']), true);
	assert.equal(wouldLoop(requires, 'c', ['a']), false);
});

test('isLock', () => {
	assert.ok(isLock('hidden') && isLock('visible') && isLock('open'));
	assert.ok(!isLock('locked') && !isLock(undefined));
});
