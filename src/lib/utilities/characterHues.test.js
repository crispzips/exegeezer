// npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTER_HUES, characterHues } from './characterHues.js';

const cast = [
	{ id: 'a', name: 'Adriana', speeches: 5 },
	{ id: 'b', name: 'Balthasar', speeches: 9 },
	{ id: 'c', name: 'Courtesan', speeches: 5 }
];

test('hues are dealt by prominence, and do not depend on the order the characters come in', () => {
	const h = characterHues(cast);
	assert.deepEqual([h.get('b'), h.get('a'), h.get('c')], CHARACTER_HUES.slice(0, 3));
	assert.deepEqual([...characterHues([...cast].reverse())], [...h]);
});

test('with more characters than hues, the hues come round again', () => {
	const many = Array.from({ length: CHARACTER_HUES.length + 2 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, speeches: 100 - i }));
	assert.equal(characterHues(many).get(`c${CHARACTER_HUES.length}`), CHARACTER_HUES[0]);
});
