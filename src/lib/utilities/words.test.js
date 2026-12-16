import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastCompletedWord, nearestWord, wordAt } from './words.js';

test('the word under a character', () => {
	assert.deepEqual(wordAt('A well-known *fact*.', 4), { word: 'well-known', start: 2, end: 12 });
	assert.equal(wordAt('Don’t go', 2)?.word, "don't");
	assert.equal(wordAt('one two', 3), null);
});

test('the word last completed', () => {
	const last = (/** @type {string} */ t) => lastCompletedWord(t, t.length)?.word ?? null;
	assert.equal(last('The cat'), 'the');
	assert.equal(last('The cat '), 'cat');
	assert.equal(last('The cat.'), 'cat');
	assert.equal(last('The *cat* s'), 'cat');
	assert.equal(last('well-'), null);
	assert.equal(last('cat'), null);
});

test('the nearest place a word stands', () => {
	assert.equal(nearestWord('The cat saw the dog', 'the', 13)?.start, 12);
	assert.equal(nearestWord('The cat saw the dog', 'the', 1)?.start, 0);
	assert.equal(nearestWord('The cat', 'dog', 0), null);
});
