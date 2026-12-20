import test from 'node:test';
import assert from 'node:assert/strict';
import { mayChange } from '#lib/paragraphLock.js';

test('an unlocked paragraph may be changed by anyone', () => {
	assert.equal(mayChange({ authors: ['a'], editors: [], lockedBy: null }, new Set(['z'])), true);
});

test('a locked paragraph may be changed by its assigned authors and editors only', () => {
	const locked = { authors: ['a', 'b'], editors: ['e'], lockedBy: 'a' };
	assert.equal(mayChange(locked, new Set(['b'])), true);
	assert.equal(mayChange(locked, new Set(['e'])), true);
	assert.equal(mayChange(locked, new Set(['z', 'y'])), false);
	assert.equal(mayChange(locked, new Set()), false);
});
