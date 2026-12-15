import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsOf, expandable } from './boxiconWords.js';

test('splits a name into words and drops alt', () => {
	assert.deepEqual(wordsOf('GlassesAlt'), ['glasses']);
	assert.deepEqual(wordsOf('ArrowLeftCircle'), ['arrow', 'left', 'circle']);
	assert.deepEqual(wordsOf('AArrowDown'), ['a', 'arrow', 'down']);
	assert.deepEqual(wordsOf('Chart2'), ['chart', 2].map(String));
});

test('direction, variant, number and shape words get no synonyms', () => {
	for (const w of ['left', 'stroke', 'circle', '2', 'slash']) assert.equal(expandable(w), false, w);
	for (const w of ['glasses', 'arrow', 'owl', 'plus', 'minus', 'check']) assert.equal(expandable(w), true, w);
});
