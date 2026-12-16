import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidates } from './archaicTerms.js';

const terms = (/** @type {string} */ text) => candidates(text).map((c) => c.term);

test('a capital opening a sentence is taken off, one inside it is kept', () => {
	assert.ok(terms('Methinks it rains.').includes('methinks'));
	assert.ok(terms('I met Fain today.').includes('Fain'));
});

test('runs of words are offered, but not across punctuation', () => {
	const found = terms('by and by, he came');
	assert.ok(found.includes('by and by'));
	assert.ok(!found.includes('by he'));
});

test('an opening apostrophe is kept and also dropped', () => {
	const found = candidates('so ’tis');
	assert.ok(found.some((c) => c.term === "'tis" && c.start === 3));
	assert.ok(found.some((c) => c.term === 'tis' && c.start === 4));
});
